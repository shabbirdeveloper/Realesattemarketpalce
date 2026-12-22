import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { Search, X, Download, ArrowRight, ChevronLeft, BedDouble, Bath, Users, MapPin, Footprints, SlidersHorizontal, Pencil, Camera } from "lucide-react";
import { useProperties } from "../hooks/useProperties.js";
import { useAuth } from "../context/AuthContext.jsx";
import { parseSmartQuery, matchesSmartSpecs, codeSearch, filterProperties, defaultFilters, vendorOf, congressWalkMin, priceOf } from "../utils/filterProperties.js";
import MultiSelectCombo from "./MultiSelectCombo.jsx";
import { ACTIVE_LOCATIONS } from "../config/locations.js";
import { imgUrl } from "../utils/media.js";
import AddToDelegationButton from "./AddToDelegationButton.jsx";
import StageBadge from "./StageBadge.jsx";
import ReportPropertyButton from "./ReportPropertyButton.jsx";
import { usePdfFormat } from "./PdfFormatPicker.jsx";
import { useFullAccess } from "./AgentLock.jsx";
import { nearbyDistance } from "./SpecGrid.jsx";
import SelectedPanel from "./SelectedPanel.jsx";
import { useSelected, addSelected, removeSelected, MAX_SELECTED } from "../utils/selection.js";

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

/** "1.2 km · 14 min walk" to the Congress Centre, from the property's nearby places. */
function congressLabel(p) {
  const raw = nearbyDistance(p.nearbyPlaces, "congress") || p.distanceFromCityCenter;
  if (!raw) return "";
  const dist = String(raw).replace(/≈\s*/g, "~").trim();
  const min = congressWalkMin(p);
  return min && !/min/i.test(dist) ? `${dist} · ${min} min walk` : dist;
}

/** Open the navbar search (full screen) from anywhere, e.g. the hero search box. */
export function openSiteSearch(q = "") {
  window.dispatchEvent(new CustomEvent("rb:open-search", { detail: { q } }));
}

/* ---------- preview of the hovered / tapped property ---------- */
function Preview({ p, onOpen }) {
  const navigate = useNavigate();
  const { full } = useFullAccess();
  const { role } = useAuth();
  const [pickFormat, pdfPicker] = usePdfFormat();
  const [i, setI] = useState(0);
  const photos = p.gallery || [];
  useEffect(() => { setI(0); }, [p.id]);
  useEffect(() => {
    if (photos.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % photos.length), 1200);
    return () => clearInterval(t);
  }, [p.id, photos.length]);
  const congress = nearbyDistance(p.nearbyPlaces, "congress") || p.distanceFromCityCenter;

  return (
    <div className="flex h-full flex-col">
      {pdfPicker}
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-mist">
        {photos[i] && <img src={imgUrl(photos[i], 700)} alt="" className="h-full w-full object-cover" />}
        <StageBadge stage={p.stage || "available"} className="absolute left-2.5 top-2.5" />
        {photos.length > 1 && (
          <span className="absolute bottom-2 right-2 rounded bg-charcoal/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
            {i + 1}/{photos.length}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-start justify-between gap-2">
        <p className="text-lg font-bold leading-snug text-charcoal">{p.title}</p>
        {p.vendorCode && <span className="mt-1 shrink-0 rounded-md bg-charcoal px-2 py-0.5 text-[10px] font-bold text-white">{p.vendorCode}</span>}
      </div>
      <p className="mt-0.5 flex items-center gap-1 text-xs text-charcoal/55">
        <MapPin className="h-3.5 w-3.5 text-gold" />
        {p.location}{p.propertyType ? ` · ${p.propertyType}` : ""}{congress ? ` · Congress ${congress}` : ""}
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold text-charcoal/70">
        <span className="flex items-center gap-1 rounded-full bg-cloud px-2.5 py-1"><BedDouble className="h-3.5 w-3.5 text-gold" />{p.bedrooms ?? "–"} Beds</span>
        <span className="flex items-center gap-1 rounded-full bg-cloud px-2.5 py-1"><Bath className="h-3.5 w-3.5 text-gold" />{p.bathrooms ?? "–"} Baths</span>
        <span className="flex items-center gap-1 rounded-full bg-cloud px-2.5 py-1"><Users className="h-3.5 w-3.5 text-gold" />{p.maxGuests ?? "–"} Guests</span>
      </div>
      {full && (
        <p className="mt-2 text-base font-bold text-charcoal">{p.price || <span className="text-sm font-semibold text-charcoal/50">Price on request</span>}</p>
      )}

      <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
        <AddToDelegationButton property={p} variant="button" className="col-span-2 w-full justify-center py-2.5 text-sm" />
        <button
          type="button"
          onClick={async () => {
            const fmt = await pickFormat(p.title);
            if (!fmt) return;
            onOpen?.();
            navigate(`/brochure/${p.slug}?download=1&format=${fmt}`);
          }}
          className="btn w-full justify-center bg-red-500 py-2.5 text-sm text-white hover:bg-red-600"
        >
          <Download className="h-4 w-4" /> PDF
        </button>
        <button
          type="button"
          onClick={() => { onOpen?.(); navigate(`/property/${p.slug}`); }}
          className={`btn-gold w-full justify-center py-2.5 text-sm ${role === "vendor" ? "col-span-2" : ""}`}
        >
          View <ArrowRight className="h-4 w-4" />
        </button>
        <div className="col-span-2 flex items-center justify-center gap-5 pt-1">
          {role === "admin" && (
            <button type="button" onClick={() => { onOpen?.(); navigate(`/admin/edit/${p.slug}`); }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-charcoal/55 transition hover:text-gold">
              <Pencil className="h-3.5 w-3.5" /> Edit
            </button>
          )}
          <ReportPropertyButton property={p} variant="link" />
        </div>
      </div>
    </div>
  );
}

/* ---------- v30 search list: sort chips, price, PDF per row ---------- */
const NAT = new Intl.Collator("de", { numeric: true, sensitivity: "base" });
const streetKey = (p) => {
  const first = String(p.address || "").split(",")[0].trim();
  return first && !/^\d{4}\b/.test(first) ? first : String(p.title || "");
};
const kmOf = (p) => {
  const v = parseFloat(String(nearbyDistance(p.nearbyPlaces, "congress") || p.distanceFromCityCenter || "").replace(",", "."));
  return Number.isFinite(v) ? v : null;
};
const timeOf = (p) => { const t = Date.parse(p.updatedAt || p.createdAt || ""); return Number.isFinite(t) ? t : null; };
const rentOf = (p) => { const n = priceOf(p); return n > 0 ? n : null; };
const SORTS = [["match", "Best match"], ["street", "Street A–Z"], ["low", "Price ↑"], ["high", "Price ↓"], ["near", "Nearest"], ["latest", "Latest"]];
function sortResults(list, by) {
  const last = (x, y, f) => (x == null) - (y == null) || (x == null ? 0 : f());
  const cmp = {
    street: (a, b) => NAT.compare(streetKey(a), streetKey(b)),
    low: (a, b) => last(rentOf(a), rentOf(b), () => rentOf(a) - rentOf(b)),
    high: (a, b) => last(rentOf(a), rentOf(b), () => rentOf(b) - rentOf(a)),
    near: (a, b) => last(kmOf(a), kmOf(b), () => kmOf(a) - kmOf(b)),
    // last updated or uploaded first
    latest: (a, b) => last(timeOf(a), timeOf(b), () => timeOf(b) - timeOf(a)),
  }[by];
  return cmp ? [...list].sort((a, b) => cmp(a, b) || NAT.compare(streetKey(a), streetKey(b))) : list;
}
const chf = (n) => `CHF ${Math.round(n).toLocaleString("de-CH").replace(/[\u2019\u02bc]/g, "'")}`;
/** Highlight the typed words in a title. */
function Marked({ text, q }) {
  const words = String(q || "").toLowerCase().split(/\s+/).filter((w) => w.length > 1 && !/^photo:/.test(w));
  if (!words.length) return text;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "ig");
  return String(text).split(re).map((part, i) =>
    i % 2 ? <mark key={i} className="rounded-[3px] bg-[#f1e2c2] text-inherit">{part}</mark> : part);
}
const PdfIcon = ({ className = "h-[17px] w-[17px]" }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M12 11v6M9.5 14.5 12 17l2.5-2.5" />
  </svg>
);

/**
 * The shared results box: list on the left, hover (or tap on a phone) →
 * preview on the right with Add to Delegation, PDF and View, plus
 * "Download all as PDF". Used by the navbar search AND the hero search.
 */
export function SearchResults({ results, q, onClose, footer = null, headerAction = null, emptyText }) {
  const navigate = useNavigate();
  const { full } = useFullAccess(); // prices only for signed-in admins, approved agents and vendors
  const [activeId, setActiveId] = useState(null);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [sort, setSort] = useState("match");
  // tick → "Add to Selected" → one share link for all of them
  const selected = useSelected();
  const [ticked, setTicked] = useState([]);
  const [showSel, setShowSel] = useState(false);
  const inSel = useMemo(() => new Set(selected), [selected]);
  const tick = (id) => {
    if (inSel.has(id)) { removeSelected(id); return; }
    setTicked((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));
  };
  const addTicked = () => {
    const room = MAX_SELECTED - selected.length;
    addSelected(ticked.slice(0, Math.max(0, room)));
    setTicked([]);
  };
  useEffect(() => { setActiveId(null); setMobilePreview(false); }, [q]);
  const sorted = useMemo(() => sortResults(results, sort), [results, sort]);
  const active = sorted.find((p) => p.id === activeId) || sorted[0] || null;

  // One catalogue PDF of everything in the results (e.g. search "EW" → all EW properties)
  const { role } = useAuth();
  const [pdfBusy, setPdfBusy] = useState("");
  const [pickFormat, pdfPicker] = usePdfFormat();
  const downloadAll = async () => {
    if (pdfBusy || results.length < 2) return;
    const term = q.trim();
    const isVendor = /^[a-z]{1,6}$/i.test(term);
    const label = isVendor ? `${term.toUpperCase()} properties` : `Search: ${term}`;
    const format = await pickFormat(`${results.length} properties · ${label}`);
    if (!format) return;
    setPdfBusy(`0/${results.length}`);
    try {
      const { downloadCatalogue } = await import("../utils/catalogPdf.js");
      await downloadCatalogue(sorted, {
        title: label,
        filename: `rebook-${term.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "catalogue"}.pdf`,
        format,
        isAdmin: role === "admin",
        onProgress: (d, n) => setPdfBusy(`${d}/${n}`),
      });
    } catch (e) {
      alert("Could not create the PDF. Please try again.");
    } finally {
      setPdfBusy("");
    }
  };

  const onePdf = async (p) => {
    const fmt = await pickFormat(p.title);
    if (!fmt) return;
    onClose?.();
    navigate(`/brochure/${p.slug}?download=1&format=${fmt}`);
  };

  if (results.length === 0) {
    return <p className="px-5 py-6 text-sm text-charcoal/55">{emptyText || `No properties match “${q.trim()}”.`}</p>;
  }
  return (
    <>
      {pdfPicker}
      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[minmax(0,1fr)_340px]">
        {/* results list */}
        <div className={`min-h-0 overflow-y-auto ${mobilePreview ? "hidden md:block" : ""}`}>
          {/* header: count · View all · one PDF of every match */}
          <div className="sticky top-0 z-[2] flex items-center justify-between gap-2 border-b border-[#e0dbd0] bg-[#fcfbf7] py-2.5 pl-4 pr-2.5 text-sm font-semibold text-[#3d3a34]">
            <span className="whitespace-nowrap">{results.length} {results.length === 1 ? "match" : "matches"}</span>
            <div className="flex flex-nowrap items-center justify-end gap-1.5">
              {headerAction}
              {results.length > 1 && (
                <button
                  type="button"
                  disabled={!!pdfBusy}
                  onClick={downloadAll}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-[7px] whitespace-nowrap rounded-full bg-gold px-3 text-[13.5px] font-semibold text-charcoal transition hover:bg-[#c7a25c] disabled:opacity-70"
                >
                  <PdfIcon />
                  {pdfBusy ? `PDF… ${pdfBusy}` : `One PDF of all ${results.length}`}
                </button>
              )}
            </div>
          </div>
          {/* sort chips */}
          {results.length > 1 && (
            <div role="group" aria-label="Sort matches"
              className="sticky top-[61px] z-[2] flex gap-1.5 overflow-x-auto border-b border-[#e0dbd0] bg-[#fcfbf7] px-2.5 pb-2.5 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {SORTS.filter(([k]) => full || (k !== "low" && k !== "high")).map(([k, t]) => (
                <button key={k} type="button" aria-pressed={sort === k}
                  onClick={(e) => { e.stopPropagation(); setSort(k); }}
                  className={`h-[34px] flex-none whitespace-nowrap rounded-full border px-[13px] text-[13.5px] font-semibold transition ${
                    sort === k ? "border-charcoal bg-charcoal text-white" : "border-[#b5ad9d] bg-white text-charcoal hover:border-charcoal"}`}>
                  {t}
                </button>
              ))}
            </div>
          )}
          <div className="p-1.5">
          {sorted.slice(0, 40).map((p, idx) => {
            const rent = full ? rentOf(p) : null;
            const price = full ? (
              rent != null ? (
                <>
                  <b className="whitespace-nowrap font-heading text-[13.5px] font-extrabold tracking-[-.01em] text-charcoal">{chf(rent)}</b>
                  <small className="text-[11px] font-semibold text-[#8a8478]">per week</small>
                </>
              ) : <b className="whitespace-nowrap text-[13px] font-bold text-[#8a8478]">Price on request</b>
            ) : null;
            return (
              <div key={p.id}
                className={`flex items-center gap-1 rounded-[14px] transition ${idx ? "shadow-[0_-1px_0_#e0dbd0]" : ""} ${active?.id === p.id ? "bg-[#e7e2d7]/70" : "hover:bg-[#e7e2d7]/70"}`}>
                {(() => {
                  const on = inSel.has(p.id) || ticked.includes(p.id);
                  return (
                    <button type="button" role="checkbox" aria-checked={on}
                      aria-label={inSel.has(p.id) ? `${p.title} is in Selected — remove` : `Tick ${p.title}`}
                      title={inSel.has(p.id) ? "In Selected — tap to remove" : "Tick to share"}
                      onClick={(e) => { e.stopPropagation(); tick(p.id); }}
                      className="grid h-11 w-8 flex-none place-items-center pl-1.5">
                      <span className={`grid h-[22px] w-[22px] place-items-center rounded-md border-2 transition ${
                        inSel.has(p.id) ? "border-gold bg-gold text-charcoal" : on ? "border-charcoal bg-charcoal text-white" : "border-[#b5ad9d] bg-white"}`}>
                        {on && <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
                      </span>
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onMouseEnter={() => setActiveId(p.id)}
                  onFocus={() => setActiveId(p.id)}
                  onClick={() => {
                    // click / tap → open the property straight away
                    onClose?.();
                    navigate(`/property/${p.slug}`);
                  }}
                  className="flex min-h-[68px] min-w-0 flex-1 items-center gap-2.5 py-[9px] pl-1 pr-2 text-left"
                >
                  {p.gallery?.[0] ? (
                    <img loading="lazy" src={imgUrl(p.gallery[0], 200)} alt="" className="h-[46px] w-[58px] shrink-0 rounded-[10px] bg-[#e7e2d7] object-cover sm:w-[66px]" />
                  ) : <span className="h-[46px] w-[58px] shrink-0 rounded-[10px] bg-[#e7e2d7] sm:w-[66px]" />}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <b className="truncate text-[15px] font-semibold leading-[1.35] text-charcoal sm:text-base"><Marked text={p.title} q={q} /></b>
                      {p.vendorCode && <span className="shrink-0 rounded bg-charcoal px-1.5 text-[10px] font-bold text-white">{p.vendorCode}</span>}
                    </span>
                    <small className="mt-px block truncate text-[13.5px] leading-[1.35] text-[#4b4740] sm:text-sm">
                      {[p.location, p.propertyType, Number(p.bedrooms) > 0 && `${p.bedrooms} bed`, Number(p.bathrooms) > 0 && `${p.bathrooms} bath`,
                        Number(p.maxGuests) > 0 && `${p.maxGuests} guest${Number(p.maxGuests) === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                    </small>
                    {congressLabel(p) && (
                      <span className="mt-0.5 flex items-center gap-1 truncate text-xs font-semibold text-charcoal/70">
                        <Footprints className="h-3.5 w-3.5 shrink-0 text-gold" />
                        <span className="truncate">{congressLabel(p)} to Congress</span>
                      </span>
                    )}
                    {price && <span className="mt-0.5 flex items-baseline gap-[5px] sm:hidden">{price}</span>}
                  </span>
                  {price && <span className="ml-auto hidden shrink-0 justify-items-end pl-2 leading-[1.2] sm:grid">{price}</span>}
                </button>
                <button
                  type="button"
                  onClick={() => onePdf(p)}
                  aria-label={`PDF of ${p.title}`}
                  className="mr-1 grid min-h-[52px] w-[52px] flex-none justify-items-center gap-px rounded-xl border border-[#ecd9d4] bg-[#fdf6f4] py-1.5 text-[11px] font-bold text-[#a3402e] transition hover:bg-[#f8e9e5]"
                >
                  <PdfIcon />PDF
                </button>
              </div>
            );
          })}
          </div>
          {/* ticked → Add to Selected · Selected (n) → share link */}
          {(ticked.length > 0 || selected.length > 0) && (
            <div className="sticky bottom-0 z-[2] flex flex-wrap items-center gap-2 border-t border-[#e0dbd0] bg-[#fcfbf7] px-3 py-2.5">
              {ticked.length > 0 ? (
                <>
                  <span className="whitespace-nowrap text-sm font-semibold">{ticked.length} ticked</span>
                  <button type="button" onClick={() => setTicked([])} className="text-sm font-semibold text-[#765920] underline underline-offset-2">Clear</button>
                  <button type="button" onClick={addTicked}
                    className="ml-auto inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full bg-charcoal px-4 text-[13.5px] font-semibold text-white">
                    Add to Selected
                  </button>
                </>
              ) : <span className="text-sm text-[#625d54]">Tick more, or make the link</span>}
              {selected.length > 0 && (
                <button type="button" onClick={() => setShowSel(true)}
                  className={`${ticked.length ? "" : "ml-auto"} inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full bg-gold px-4 text-[13.5px] font-bold text-charcoal transition hover:bg-[#c7a25c]`}>
                  Selected ({selected.length})<span className="hidden sm:inline">&nbsp;· Link</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* preview (right on desktop, full panel on phones after a tap) */}
        {active && (
          <div className={`min-h-0 overflow-y-auto border-l border-[#e0dbd0] bg-cloud/60 p-4 ${mobilePreview ? "block" : "hidden md:block"}`}>
            <button type="button" onClick={() => setMobilePreview(false)} className="mb-3 flex items-center gap-1 text-sm font-semibold text-charcoal/70 md:hidden">
              <ChevronLeft className="h-4 w-4" /> Back to results
            </button>
            <Preview p={active} onOpen={onClose} />
          </div>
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
        className="mx-auto mt-2 flex max-h-[calc(100dvh-74px)] w-[calc(100vw-16px)] max-w-[1080px] flex-col gap-2 md:mt-3 md:max-h-[calc(100dvh-108px)]"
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
                searchPlaceholder="Search vendors…"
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
        className="flex h-11 w-11 shrink-0 items-center justify-center gap-2 rounded-full border border-[#e0dbd0] text-charcoal transition hover:bg-mist 2xl:w-56 2xl:justify-start 2xl:px-4"
      >
        <Search className="h-[18px] w-[18px] shrink-0 text-gold" />
        <span className="hidden truncate text-sm text-charcoal/50 2xl:inline">Search properties…</span>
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
