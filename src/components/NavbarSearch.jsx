import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { Search, X, SlidersHorizontal, Camera } from "lucide-react";
import { useProperties } from "../hooks/useProperties.js";
import { useMedia } from "../hooks/useMedia.js";
import { useCatalogue } from "../hooks/useCatalogue.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { parseSmartQuery, matchesSmartSpecs, codeSearch, filterProperties, defaultFilters, vendorOf, stageGroup } from "../utils/filterProperties.js";
import { NAT, chf, rentOf, congressKm, congressRaw, walkMin, carMin, townOf } from "../utils/homes.js";
import MultiSelectCombo from "./MultiSelectCombo.jsx";
import { ACTIVE_LOCATIONS } from "../config/locations.js";
import { imgUrl } from "../utils/media.js";
import { usePdfFormat } from "./PdfFormatPicker.jsx";
import { useFullAccess } from "./AgentLock.jsx";
import SelectedPanel from "./SelectedPanel.jsx";
import Ic from "./v35/Ic.jsx";
import PropertyPeek from "./v35/PropertyPeek.jsx";
import { useSelected, addSelected, removeSelected, clearSelected, MAX_SELECTED } from "../utils/selection.js";

const isHidden = (p) => (p.visibleAgents === false && !p._forceVisible) || p.archivedAt;

/** Same matching as the main search: vendor/code, "3bed 2bath", name, street, area, type. */
export function findProperties(list, raw) {
  const q = String(raw || "").trim().toLowerCase();
  if (!q) return [];
  const visible = list.filter((p) => !isHidden(p));
  const byCode = codeSearch(visible, q);
  if (byCode) return byCode;
  const specs = parseSmartQuery(q);
  const scored = [];
  for (const p of visible) {
    if (!matchesSmartSpecs(p, specs)) continue;
    const hay = `${p.title} ${p.address || ""} ${p.location || ""} ${p.propertyType || ""} ${p.propertyCode || ""} ${p.vendorCode || ""} ${p.slug || ""}`.toLowerCase();
    if (!specs.words.every((w) => hay.includes(w))) continue;
    const t = String(p.title).toLowerCase();
    scored.push({ p, s: t.startsWith(q) ? 0 : t.includes(q) ? 1 : 2 });
  }
  return scored.sort((a, b) => a.s - b.s).map((x) => x.p);
}

const N25 = Array.from({ length: 25 }, (_, i) => String(i + 1));
function Field({ label, children, as: Tag = "label", className = "" }) {
  return (
    <Tag className={`block min-w-0 rounded-xl px-3 py-1.5 ${className}`}>
      <span className="block text-[11px] font-bold text-charcoal/70">{label}</span>
      {children}
    </Tag>
  );
}

/** Open the navbar search (full screen) from anywhere, e.g. the hero search box. */
export function openSiteSearch(q = "") {
  window.dispatchEvent(new CustomEvent("rb:open-search", { detail: { q } }));
}

/* ---------- search list: sort, quick filters, price, PDF per row (v35) ---------- */
const streetKey = (p) => {
  const first = String(p.address || "").split(",")[0].trim();
  return first && !/^\d{4}\b/.test(first) ? first : String(p.title || "");
};
const timeOf = (p) => { const t = Date.parse(p.updatedAt || p.createdAt || ""); return Number.isFinite(t) ? t : null; };
const SORTS = [["match", "Best match"], ["street", "Street A–Z"], ["low", "Price ↑"], ["high", "Price ↓"], ["near", "Nearest"], ["latest", "Latest"]];
function sortResults(list, by) {
  const last = (x, y, f) => (x == null) - (y == null) || (x == null ? 0 : f());
  const cmp = {
    street: (a, b) => NAT.compare(streetKey(a), streetKey(b)),
    low: (a, b) => last(rentOf(a), rentOf(b), () => rentOf(a) - rentOf(b)),
    high: (a, b) => last(rentOf(a), rentOf(b), () => rentOf(b) - rentOf(a)),
    near: (a, b) => last(congressKm(a), congressKm(b), () => congressKm(a) - congressKm(b)),
    // last updated or uploaded first
    latest: (a, b) => last(timeOf(a), timeOf(b), () => timeOf(b) - timeOf(a)),
  }[by];
  return cmp ? [...list].sort((a, b) => cmp(a, b) || NAT.compare(streetKey(a), streetKey(b))) : list;
}
/** Highlight the typed words. */
function Marked({ text, q }) {
  const words = String(q || "").toLowerCase().split(/\s+/).filter((w) => w.length > 1 && !/^photo:/.test(w));
  if (!words.length || !text) return text || null;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "ig");
  return String(text).split(re).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}
const ROWS = 40;
const NO_FILTER = { avail: false, beds: 0, area: "" };

/**
 * The shared results box (navbar search AND hero search).
 * Computer: the list on the left, every detail of the property being looked at on the right
 * (point at a row, or use the arrow keys). Phones and tablets: "Details" opens under the row.
 * Ticked properties become one PDF, or one offer with a share link.
 */
export function SearchResults({ results, q, onClose, footer = null, headerAction = null, emptyText }) {
  const navigate = useNavigate();
  const { full } = useFullAccess(); // prices only for signed-in admins, approved agents and vendors
  const { role } = useAuth();
  const wide = useMedia("(min-width: 1001px)");
  const canTick = role === "admin" || role === "agent";
  const [activeId, setActiveId] = useState(null);
  const [openId, setOpenId] = useState(null); // phones: the row whose details are open
  const [sort, setSort] = useState("match");
  const [f, setF] = useState(NO_FILTER);
  const [tools, setTools] = useState(false); // phone: sorting and filters are open
  const selected = useSelected();
  const [showSel, setShowSel] = useState(false);
  const inSel = useMemo(() => new Set(selected), [selected]);
  const [pickFormat, pdfPicker] = usePdfFormat();
  const cat = useCatalogue();
  const listRef = useRef(null);
  const timer = useRef(0);
  const last = useRef({ x: 0, y: 0, right: false });
  useEffect(() => { setActiveId(null); setOpenId(null); }, [q]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const on = f.avail || f.beds || f.area, setOn = (f.avail ? 1 : 0) + (f.beds ? 1 : 0) + (f.area ? 1 : 0) + (sort !== "match" ? 1 : 0);
  const passed = useMemo(() => (!on ? results : results.filter((p) =>
    (!f.avail || stageGroup(p.stage) === "available") && (!f.beds || Number(p.bedrooms) >= f.beds) && (!f.area || townOf(p) === f.area))), [results, f, on]);
  const sorted = useMemo(() => sortResults(passed, sort), [passed, sort]);
  const areas = useMemo(() => [...new Set(results.map(townOf))].sort(), [results]);
  const maxBeds = useMemo(() => Math.max(1, ...results.map((p) => Number(p.bedrooms) || 0)), [results]);
  const active = sorted.find((p) => p.id === activeId) || sorted[0] || null;

  const tick = (id) => {
    if (inSel.has(id)) { removeSelected(id); return; }
    if (selected.length >= MAX_SELECTED) { alert(`At most ${MAX_SELECTED} properties at once.`); return; }
    addSelected([id]);
  };
  const term = q.trim();
  const isVendor = /^[a-z]{1,6}$/i.test(term);
  const allPdf = () => cat.make(sorted, isVendor ? `${term.toUpperCase()} properties` : `Search: ${term}`, term);
  const byId = useMemo(() => new Map(results.map((p) => [p.id, p])), [results]);
  const { properties } = useProperties();
  const tickedPdf = () => {
    const all = new Map(properties.map((p) => [p.id, p]));
    const list = selected.map((id) => all.get(id) || byId.get(id)).filter(Boolean);
    cat.make(list, `${list.length} selected`, "selection");
  };
  const onePdf = async (p) => {
    const fmt = await pickFormat(p.title);
    if (!fmt) return;
    onClose?.();
    navigate(`/brochure/${p.slug}?download=1&format=${fmt}`);
  };
  const go = (p) => { onClose?.(); navigate(`/property/${p.slug}`); };

  // arrow keys move through the list while typing
  const keyRef = useRef(null);
  keyRef.current = (e) => {
    if (!wide || !["ArrowDown", "ArrowUp"].includes(e.key) || !sorted.length) return;
    if (/^(textarea|select)$/i.test(e.target.tagName) || document.querySelector("[role=dialog][aria-modal=true]")) return;
    e.preventDefault();
    const at = sorted.findIndex((p) => p.id === active?.id);
    const next = sorted[Math.max(0, Math.min(Math.min(sorted.length, ROWS) - 1, at + (e.key === "ArrowDown" ? 1 : -1)))];
    setActiveId(next.id);
    listRef.current?.querySelector(`[data-id="${next.id}"]`)?.scrollIntoView({ block: "nearest" });
  };
  useEffect(() => {
    const k = (e) => keyRef.current(e);
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, []);

  if (results.length === 0) {
    return <p className="px-5 py-6 text-sm text-charcoal/55">{emptyText || `No properties match “${term}”.`}</p>;
  }
  const nm = (n) => (n === 1 ? "1 match" : `${n} matches`);
  const chip = (key, text, pressed, act) => (
    <button key={key} type="button" aria-pressed={pressed} onClick={(e) => { e.stopPropagation(); act(); }}>{text}</button>
  );
  const box = (p) => (
    <><input type="checkbox" checked={inSel.has(p.id)} onChange={() => tick(p.id)} aria-label={`Tick ${p.title}`} /><span aria-hidden="true"><Ic n="tick" /></span></>
  );

  return (
    <>
      {pdfPicker}
      {cat.ui}
      <div className="v35 sr35">
        <div ref={listRef} className={`sug ${wide ? "duo" : `slim ${tools ? "slimopen" : ""}`} ${canTick ? "cantick" : ""} ${openId ? "opened" : ""}`}
          onPointerMove={(e) => {
            const dx = e.clientX - last.current.x, dy = e.clientY - last.current.y;
            if (Math.abs(dx) + Math.abs(dy) > 3) last.current = { x: e.clientX, y: e.clientY, right: dx > Math.abs(dy) * 0.8 };
          }}
          onPointerLeave={() => clearTimeout(timer.current)}>
          <div className="sugtop">
            <div className="sughead">
              <span>{on ? (wide ? `${sorted.length} of ${nm(results.length)}` : `${sorted.length} of ${results.length}`) : nm(results.length)}</span>
              {/* phone and tablet: one short line; sorting and filters open below it */}
              {!wide && results.length > 1 && <button type="button" className="sugset" aria-expanded={tools} aria-label={`Sort and filter${setOn ? `, ${setOn} on` : ""}`} onClick={(e) => { e.stopPropagation(); setTools(!tools); listRef.current?.scrollTo({ top: 0 }); }}><Ic n="filter" /><b>Sort<u> and filter</u></b>{setOn > 0 && <i>{setOn}</i>}</button>}
              <div className="flex flex-nowrap items-center justify-end gap-1.5">
                {wide && headerAction}
                {sorted.length > 1 && (
                  <button type="button" className="sugall" disabled={!!cat.busy} onClick={allPdf} aria-label={`One PDF of all ${sorted.length}`}>
                    <Ic n="pdf" />{cat.busy ? `PDF… ${cat.busy}` : wide ? `One PDF of all ${sorted.length}` : "All PDF"}
                  </button>
                )}
              </div>
            </div>
            {results.length > 1 && (wide || tools) && (
              <div className="sugbar">
                <div className="sugsort" role="group" aria-label="Sort matches">
                  <span className="sgl">Sort</span>
                  {SORTS.filter(([k]) => full || (k !== "low" && k !== "high")).map(([k, t]) => chip(k, t, sort === k, () => setSort(k)))}
                </div>
                <div className="sugsort sugfil" role="group" aria-label="Filter matches">
                  <span className="sgl">Filter</span>
                  {chip("a", "Available", f.avail, () => setF({ ...f, avail: !f.avail }))}
                  {[1, 2, 3, 4].filter((n) => n <= maxBeds).map((n) => chip(n, `${n}+ bed`, f.beds === n, () => setF({ ...f, beds: f.beds === n ? 0 : n })))}
                  {(areas.length > 1 || f.area) && areas.map((a) => chip(a, a, f.area === a, () => setF({ ...f, area: f.area === a ? "" : a })))}
                  {on && <button type="button" className="sgclr" onClick={(e) => { e.stopPropagation(); setF(NO_FILTER); }}>Clear</button>}
                </div>
              </div>
            )}
          </div>

          {!sorted.length && (
            <p className="sugnone">No match with these filters. <button type="button" className="vtext" onClick={(e) => { e.stopPropagation(); setF(NO_FILTER); }}>Clear filters</button></p>
          )}
          {sorted.slice(0, ROWS).map((p) => {
            const rent = full ? rentOf(p) : null;
            const km = congressKm(p);
            const raw = congressRaw(p);
            const open = !wide && openId === p.id;
            return (
              <Fragment key={p.id}>
                <div data-id={p.id} className={`sugitem ${(wide ? active?.id === p.id : open) ? "on" : ""} ${inSel.has(p.id) ? "ticked" : ""}`}
                  onPointerOver={(e) => {
                    if (!wide || e.pointerType !== "mouse" || p.id === activeId) return;
                    clearTimeout(timer.current); // moving towards the details must not change the property on the way
                    timer.current = setTimeout(() => setActiveId(p.id), last.current.right ? 280 : 70);
                  }}>
                  {canTick && <label className="sugtick">{box(p)}</label>}
                  <button type="button" className="sugrow" onFocus={() => wide && setActiveId(p.id)} onClick={() => go(p)}>
                    {p.gallery?.[0] ? <img loading="lazy" src={imgUrl(p.gallery[0], 200)} alt="" /> : <i className="sugnoimg" />}
                    <span>
                      <b><Marked text={p.title} q={q} />{p.vendorCode && <> <i className="sugcode"><Marked text={p.vendorCode} q={q} /></i></>}</b>
                      <small>
                        <span><Marked text={p.location} q={q} /></span>
                        <span>{[p.propertyType, Number(p.bedrooms) > 0 && `${p.bedrooms}\u00a0bed`, Number(p.bathrooms) > 0 && `${p.bathrooms}\u00a0bath`,
                          Number(p.maxGuests) > 0 && `${p.maxGuests}\u00a0guest${Number(p.maxGuests) === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}</span>
                        {km != null ? <span className="sugkm"><Ic n="walk" />{walkMin(km)} min<Ic n="car" />{carMin(km)} min to Congress</span>
                          : raw ? <span className="sugkm"><Ic n="walk" />{String(raw).replace(/≈\s*/g, "")} to Congress</span> : null}
                      </small>
                    </span>
                    {full && (rent != null
                      ? <em className="sugp"><b>{chf(rent)}</b><small>per week</small></em>
                      : <em className="sugp none"><b>Price on request</b></em>)}
                  </button>
                  <button type="button" className="sugpdf" onClick={() => onePdf(p)} aria-label={`PDF of ${p.title}`}><Ic n="pdf" /><span>PDF</span></button>
                  {!wide && (
                    <button type="button" className="suginfo" aria-expanded={open} aria-label={`All details of ${p.title}`}
                      onClick={(e) => {
                        setOpenId(open ? null : p.id);
                        const it = e.currentTarget.closest(".sugitem");
                        if (!open) setTimeout(() => { const l = listRef.current; if (l && it) l.scrollTo({ top: it.offsetTop - (l.querySelector(".sugtop")?.offsetHeight || 0), behavior: "smooth" }); }, 40);
                      }}>
                      <Ic n="down" /><span>Details</span>
                    </button>
                  )}
                </div>
                {open && (
                  <div className="pkunder">
                    <PropertyPeek property={p} onOpen={onClose} tick={canTick ? <label className="pktick">{box(p)}Tick for one PDF or offer</label> : null} />
                  </div>
                )}
              </Fragment>
            );
          })}
          {sorted.length > ROWS && (
            <p className="px-4 py-3 text-center text-sm text-[#625d54]">Showing {ROWS} of {sorted.length}. Type more, or use “View all”.</p>
          )}

          {!wide && headerAction && sorted.length > 3 && <div className="sugmorewrap">{headerAction}</div>}
          {canTick && (
            <div className={`sugfoot ${selected.length ? "has" : ""}`}>
              {selected.length ? (
                <>
                  <span role="status"><b>{selected.length} ticked</b><button type="button" onClick={clearSelected}>Clear</button></span>
                  <button type="button" className="pkpdf" disabled={!!cat.busy} onClick={tickedPdf}><Ic n="pdf" />{cat.busy || "One PDF"}</button>
                  <button type="button" className="vbtn gold" onClick={() => setShowSel(true)}><Ic n="send" />Send offer</button>
                </>
              ) : <span>{wide ? "Tick properties to make one PDF or offer" : "Open the details to tick a property for one PDF"}</span>}
            </div>
          )}
        </div>

        {wide && active && (
          <div className="peek" role="region" aria-label="Property details"><PropertyPeek property={active} onOpen={onClose} /></div>
        )}
      </div>
      {footer}
      {showSel && <SelectedPanel onClose={() => setShowSel(false)} />}
    </>
  );
}

/**
 * Navbar search (desktop + mobile).
 * Type → result list. Hover a result (or tap on a phone) → its preview opens
 * on the right with Add to Delegation, Download PDF and View.
 */
export default function NavbarSearch() {
  const { properties } = useProperties();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef(null);
  const barRef = useRef(null);


  // Same filters as the home "Find your stay" card, shown right under the search box
  const [loc, setLoc] = useState("");
  const [vendor, setVendor] = useState(""); // comma list, e.g. "EW,B"
  const [beds, setBeds] = useState("");
  const [baths, setBaths] = useState("");
  const hasFilters = !!(loc || vendor || beds || baths);
  // Vendor choices come from the properties themselves (EW-22 → EW)
  const vendorOptions = useMemo(() => {
    const n = {};
    for (const p of properties) {
      if (isHidden(p)) continue;
      const v = vendorOf(p);
      if (v) n[v] = (n[v] || 0) + 1;
    }
    return Object.entries(n).sort((a, b) => a[0].localeCompare(b[0])).map(([value, count]) => ({ value, count }));
  }, [properties]);
  // Photo search: upload a picture → the properties that have this photo
  const [photo, setPhoto] = useState(null); // { name, preview, ids: [...], busy, error }
  const fileRef = useRef(null);
  const pickPhoto = async (file) => {
    if (!file) return;
    const preview = URL.createObjectURL(file);
    setQ("");
    setPhoto({ name: file.name, preview, ids: [], busy: true, error: "" });
    try {
      const { findByPhoto } = await import("../utils/photoHash.js");
      const hits = await findByPhoto(file);
      setPhoto({ name: file.name, preview, ids: hits.map((h) => h.propertyId), busy: false, error: "" });
    } catch (e) {
      setPhoto({ name: file.name, preview, ids: [], busy: false, error: e.message || "Photo search failed." });
    }
  };
  const photoResults = useMemo(() => {
    if (!photo?.ids?.length) return [];
    const byId = new Map(properties.map((p) => [p.id, p]));
    return photo.ids.map((id) => byId.get(id)).filter(Boolean);
  }, [photo, properties]);

  const results = useMemo(() => {
    const base = hasFilters
      ? filterProperties(properties, { ...defaultFilters, location: loc, vendor, bedrooms: beds, bathrooms: baths })
      : properties;
    if (q.trim()) return findProperties(base, q);
    return hasFilters ? base.filter((p) => !isHidden(p)) : [];
  }, [properties, q, loc, vendor, beds, baths, hasFilters]);
  const navigate = useNavigate();
  const toListings = () => {
    const ps = new URLSearchParams();
    if (q.trim()) ps.set("keyword", q.trim());
    if (loc) ps.set("location", loc);
    if (vendor) ps.set("vendor", vendor);
    if (beds) ps.set("bedrooms", beds);
    if (baths) ps.set("bathrooms", baths);
    setOpen(false);
    navigate(`/listings${ps.toString() ? `?${ps}` : ""}`);
  };

  const close = () => { setOpen(false); };
  useEffect(() => { close(); }, [location.pathname]);
  useEffect(() => {
    if (!open) return;
    setTimeout(() => inputRef.current?.focus(), 30);
    const key = (e) => {
      if (e.key === "Escape") close();
      // ⌘K / Ctrl+K also opens it (handled below when closed)
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);
  useEffect(() => {
    const k = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(true); }
    };
    // The hero search box opens THIS search (full screen) — see openSiteSearch()
    const ext = (e) => { setQ(e.detail?.q || ""); setOpen(true); };
    document.addEventListener("keydown", k);
    window.addEventListener("rb:open-search", ext);
    return () => { document.removeEventListener("keydown", k); window.removeEventListener("rb:open-search", ext); };
  }, []);

  // Full-screen search: the whole page is dimmed while open; the results
  // box (under the navbar) appears as soon as something is typed.
  const sel = "h-9 w-full min-w-0 cursor-pointer appearance-none truncate border-0 bg-transparent p-0 pr-4 text-[15px] font-medium text-charcoal outline-none focus:ring-0";
  const showResults = !!q.trim() || hasFilters || !!photo;
  const panel = open && (
    <div className="fixed inset-x-0 bottom-0 top-[58px] z-[45] bg-[#0b171c80] backdrop-blur-[2px] md:top-[84px]" onMouseDown={close}>
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="mx-auto mt-2 flex max-h-[calc(100dvh-74px)] w-[calc(100vw-16px)] max-w-[1180px] flex-col gap-2 md:mt-3 md:max-h-[calc(100dvh-108px)]"
      >
        {/* filters — same as the home "Find your stay" card */}
        <div className="shrink-0 rounded-[22px] border border-[#e0dbd0] bg-[#fcfbf7] p-2 shadow-[0_18px_50px_#1a1a1a26]">
          <div className="grid grid-cols-2 gap-1 md:grid-cols-[1fr_1fr_1fr_1.1fr_auto] md:items-center">
            <Field label="Location">
              <select value={loc} onChange={(e) => setLoc(e.target.value)} className={sel}>
                <option value="" hidden={!loc}>All</option>
                {ACTIVE_LOCATIONS.map((l) => <option key={l}>{l}</option>)}
              </select>
            </Field>
            <Field label="Bedrooms">
              <select value={beds} onChange={(e) => setBeds(e.target.value)} className={sel}>
                <option value="" hidden={!beds}>Any</option>
                {N25.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </Field>
            <Field label="Bathrooms">
              <select value={baths} onChange={(e) => setBaths(e.target.value)} className={sel}>
                <option value="" hidden={!baths}>Any</option>
                {N25.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </Field>
            <Field as="div" label="Vendor">
              <MultiSelectCombo
                label="Vendor"
                value={vendor}
                onChange={setVendor}
                options={vendorOptions}
                searchable={false}
                buttonClassName="h-9 text-[15px] font-medium text-charcoal"
              />
            </Field>
            <div className="col-span-2 flex items-center gap-2 md:col-span-1">
              <button type="button" onClick={toListings}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-gold px-6 text-sm font-bold text-charcoal transition hover:bg-[#c7a25c] md:flex-none">
                <Search className="h-4 w-4" /> Search
              </button>
              <button type="button" onClick={toListings} title="More filters"
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-[#e0dbd0] px-3 text-sm font-semibold text-charcoal hover:border-charcoal">
                <SlidersHorizontal className="h-4 w-4" /><span className="md:hidden">More filters</span>
              </button>
            </div>
          </div>
        </div>

        {showResults && (
          <div
            role="dialog"
            aria-label="Search results"
            className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[24px] border border-[#e0dbd0] bg-[#fcfbf7] shadow-[0_18px_50px_#1a1a1a40]"
          >
            {photo && !q.trim() ? (
              <>
                <div className="flex shrink-0 items-center gap-3 border-b border-[#e0dbd0] px-4 py-2.5">
                  <img src={photo.preview} alt="" className="h-10 w-14 rounded-lg object-cover" />
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold text-charcoal">
                    {photo.busy ? "Looking for this photo…" : photo.error ? photo.error
                      : photoResults.length ? `Found in ${photoResults.length} ${photoResults.length === 1 ? "property" : "properties"}`
                      : "No property has this photo."}
                  </p>
                  <button type="button" onClick={() => setPhoto(null)} className="text-xs font-bold text-charcoal/55 hover:text-charcoal">Clear</button>
                </div>
                {!photo.busy && !photo.error && photoResults.length > 0 && (
                  <SearchResults results={photoResults} q={`photo:${photo.name}`} onClose={close} />
                )}
              </>
            ) : (
              <SearchResults
                results={results}
                q={q || [loc, beds && `${beds} bed`, baths && `${baths} bath`, vendor && `vendor ${vendor}`].filter(Boolean).join(" · ")}
                onClose={close}
                emptyText="No properties match these choices."
                headerAction={results.length > 0 && (
                  <button
                    type="button"
                    onClick={toListings}
                    className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-full border border-[#b5ad9d] bg-white px-3 text-[13.5px] font-semibold text-charcoal transition hover:border-charcoal"
                  >
                    View all<span className="hidden sm:inline">&nbsp;{results.length}</span>
                  </button>
                )}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* desktop: pill · phones: icon */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search properties"
        className="flex h-11 w-11 shrink-0 items-center justify-center gap-2 rounded-full border border-[#e0dbd0] text-charcoal transition hover:bg-mist min-[1720px]:w-56 min-[1720px]:justify-start min-[1720px]:px-4"
      >
        <Search className="h-[18px] w-[18px] shrink-0 text-gold" />
        <span className="hidden truncate text-sm text-charcoal/50 min-[1720px]:inline">Search properties…</span>
      </button>

      {/* Open: the navbar itself turns into the search box (covers logo + menu) */}
      {open && (
        <div ref={barRef} className="absolute inset-0 z-20 flex items-center gap-3 bg-cloud md:rounded-full px-4 md:bg-white md:px-6">
          <Search className="h-5 w-5 shrink-0 text-gold" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => { setQ(e.target.value); if (photo) setPhoto(null); }}
            placeholder="Search name, street, type, vendor (EW) or code (EW-22)…"
            className="h-full min-w-0 flex-1 border-0 bg-transparent text-base font-medium text-charcoal outline-none placeholder:text-charcoal/45 focus:ring-0 focus-visible:!ring-0 focus-visible:!ring-offset-0"
            autoComplete="off"
            enterKeyHint="search"
          />
          {/* 📷 search by picture */}
          <input ref={fileRef} type="file" accept="image/*" className="hidden"
            onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
          <button type="button" onClick={() => fileRef.current?.click()} aria-label="Search by photo" title="Search by photo"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#e0dbd0] text-charcoal transition hover:border-gold hover:text-gold">
            <Camera className="h-4 w-4" />
          </button>
          <button type="button" onClick={close} aria-label="Close search" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-mist">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {typeof document !== "undefined" && panel && createPortal(panel, document.body)}
    </>
  );
}
