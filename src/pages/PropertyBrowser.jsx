import { usePhotos } from "../components/v40/PhotoViewer.jsx";
import { useCardLook } from "../hooks/useCardLook.js";
import { useState, useMemo, useEffect, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useSaved } from "../context/SavedContext.jsx";
import {
  Search,
  MapPin,
  SlidersHorizontal,
  LayoutGrid,
  List as ListIcon,
  X,
  Pause,
  Play,
  ChevronRight,
  ChevronDown,
  Map as MapIcon,
  Camera,
  ArrowUpDown,
  AlignJustify,
  Table2,
} from "lucide-react";
import PropertyCard from "../components/PropertyCard.jsx";
import StageBadge from "../components/StageBadge.jsx";
import { congressKm, walkMin, plural } from "../utils/homes.js";
import PropertyCardSkeleton from "../components/PropertyCardSkeleton.jsx";
import PriceRangeSlider from "../components/PriceRangeSlider.jsx";
import MultiSelectCombo from "../components/MultiSelectCombo.jsx";
import PropertyMap from "../components/PropertyMap.jsx";
import { useProperties } from "../hooks/useProperties.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useFullAccess } from "../components/AgentLock.jsx";
import {
  filterProperties,
  defaultFilters,
  sortOptions,
  parseSmartQuery,
  matchesSmartSpecs,
  codeSearch,
  priceOf,
  vendorOf,
  listOf,
  stageGroup,
} from "../utils/filterProperties.js";
import { NEXT_WEF } from "../services/propertyFlags.js";
import { ACTIVE_LOCATIONS, matchesLocation } from "../config/locations.js";
import { imgUrl } from "../utils/media.js";
import { SearchResults, findProperties } from "../components/NavbarSearch.jsx";
import Ic from "../components/v35/Ic.jsx";
import CompactList from "../components/v35/CompactList.jsx";
import PropertyTable from "../components/admin/PropertyTable.jsx";
import SelectBar from "../components/v35/SelectBar.jsx";
import { ServiceRow } from "../components/v35/ServiceParts.jsx";
import { useOfferFlow, useRequestPaste } from "../hooks/useOfferFlow.jsx";
import { useSelected, addSelected, removeSelected, MAX_SELECTED } from "../utils/selection.js";

/* ============================================================
   Home — "Version C" layout:
   rounded hero photo · floating Find-your-stay card ·
   sidebar filters + property grid (live filtering on the page).
   ============================================================ */

const HERO = "https://images.unsplash.com/photo-1483728642387-6c3bdd6c93e5?auto=format&fit=crop&q=75&w=2200";
const N25 = Array.from({ length: 25 }, (_, i) => String(i + 1));
/** Bedrooms choices: Studio (0), then 1 to 20. */
const BED_OPTS = [["0", "Studio"], ...Array.from({ length: 20 }, (_, i) => [String(i + 1), String(i + 1)])];
const BedOptions = ({ value = "" }) => (
  <>
    <option value="" hidden={!value}>Any</option>
    {BED_OPTS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
  </>
);
/** Walking time to the Congress Centre, in minutes. */
const WALK_OPTS = ["2", "5", "10", "15", "20"];
const PAGE = 24;
const isHidden = (p) => (p.visibleAgents === false && !p._forceVisible) || p.archivedAt;

/* ---------- small building blocks ---------- */
function Cell({ label, children, className = "", as: Tag = "label" }) {
  return (
    <Tag
      className={`relative block min-w-0 cursor-pointer rounded-[18px] px-5 py-3 transition hover:bg-mist focus-within:bg-white focus-within:ring-2 focus-within:ring-gold ${className}`}
    >
      <span className="block text-xs font-bold leading-normal text-charcoal">{label}</span>
      {children}
    </Tag>
  );
}

const cellInput =
  "block h-[26px] w-full min-w-0 appearance-none truncate rounded-none border-0 bg-transparent p-0 text-base font-medium leading-[26px] text-charcoal shadow-none outline-none placeholder:text-charcoal/50 focus:ring-0 focus-visible:!rounded-none focus-visible:!shadow-none focus-visible:!outline-none focus-visible:!ring-0 focus-visible:!ring-offset-0 [&::-webkit-search-cancel-button]:hidden";

function Opt({ label, value, onChange, children }) {
  return (
    <label className="flex min-h-[44px] items-center gap-2 text-sm">
      <span className="whitespace-nowrap text-charcoal/60">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="max-w-[190px] cursor-pointer border-0 bg-transparent py-0 pl-0 pr-6 text-sm font-semibold text-charcoal outline-none focus:ring-0 focus-visible:!ring-0 focus-visible:!ring-offset-0"
      >
        {children}
      </select>
    </label>
  );
}

/* ---------- sidebar / drawer filters ---------- */
/** Filter section that opens and closes with the arrow (open by default). */
const Fs = ({ title, children }) => (
  <details open className="group min-w-0 border-t border-charcoal/10 py-[18px]">
    <summary className="flex min-h-[32px] cursor-pointer list-none items-center justify-between gap-3 font-bold [&::-webkit-details-marker]:hidden">
      {title}
      <ChevronDown className="h-5 w-5 shrink-0 text-charcoal/60 transition group-open:rotate-180" />
    </summary>
    <div className="mt-2.5">{children}</div>
  </details>
);

function FilterPanel({ filters, set, toggleType, counts, full, sliderMax, clear, active, compact, onShowMap }) {
  const types = filters.propertyType ? filters.propertyType.split(",") : [];
  const locs = listOf(filters.location);
  const vendors = listOf(filters.vendor);
  const stages = listOf(filters.stage);
  const toggleIn = (key, list, v) =>
    set(key, (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]).join(","));
  const box = "h-5 w-5 shrink-0 cursor-pointer accent-[#1a1a1a]";
  const row = "flex min-h-[40px] cursor-pointer items-center gap-3 py-1.5 text-[15px]";
  return (
    <div>
      {compact && (
        <Fs title="Rooms and guests">
          {[["bedrooms", "Bedrooms"], ["bathrooms", "Bathrooms"], ["guests", "Maximum guests"]].map(([k, t]) => (
            <label key={k} className="flex items-center justify-between gap-3 py-1.5 text-[15px]">
              {t}
              <select value={filters[k]} onChange={(e) => set(k, e.target.value)} className="field-luxe w-28 py-2">
                {k === "bedrooms" ? <BedOptions value={filters[k]} /> : (
                  <>
                    <option value="" hidden={!filters[k]}>Any</option>
                    {N25.map((n) => <option key={n} value={n}>{n}</option>)}
                  </>
                )}
              </select>
            </label>
          ))}
          <label className="flex items-center justify-between gap-3 py-1.5 text-[15px]">
            Walk to Congress
            <select value={filters.congressWalk} onChange={(e) => set("congressWalk", e.target.value)} className="field-luxe w-28 py-2">
              <option value="" hidden={!filters.congressWalk}>Any</option>
              {WALK_OPTS.map((m) => <option key={m} value={m}>{`≤ ${m} min`}</option>)}
            </select>
          </label>
          <label className="flex items-center justify-between gap-3 py-1.5 text-[15px]">
            Sort by
            <select value={filters.sort} onChange={(e) => set("sort", e.target.value)} className="field-luxe w-44 py-2">
              {sortOptions.map((o) => <option key={o.value} value={o.value}>{o.value === "latest" ? "Default" : o.label}</option>)}
            </select>
          </label>
        </Fs>
      )}

      {!compact && (
        <button
          type="button"
          onClick={onShowMap}
          className="mb-5 grid h-[130px] w-full place-content-center justify-items-center gap-2 rounded-[20px] bg-mist"
          style={{
            background:
              "repeating-linear-gradient(28deg,transparent 0 38px,#e0dbd0 38px 40px),repeating-linear-gradient(118deg,transparent 0 56px,#e0dbd0 56px 58px),#e7e2d7",
          }}
        >
          <MapPin className="h-7 w-7 fill-charcoal text-white" />
          <b className="rounded-full bg-charcoal px-[18px] py-[7px] text-sm text-white">Show on map</b>
        </button>
      )}

      {!compact && <h3 className="mb-3.5 text-lg font-bold">Filter by</h3>}

      {/* v30: Status (admin status / live status) */}
      <Fs title="Status">
        {[["available", "Available"], ["offered", "Offered"], ["reserved", "Reserved"], ["sold", "Sold out"], ["next", `Book for ${NEXT_WEF}`]].map(([k, t]) => (
          <label key={k} className={row}>
            <input type="checkbox" checked={stages.includes(k)} onChange={() => toggleIn("stage", stages, k)} className={box} />
            <span className="min-w-0 flex-1">{t}</span>
            <small className="text-[13px] text-charcoal/50">{counts.stages?.[k] || 0}</small>
          </label>
        ))}
      </Fs>

      <Fs title="Location">
        <label className={row}>
          <input type="checkbox" checked={locs.length === 0} onChange={() => set("location", "")} className={box} />
          <span className="min-w-0 flex-1">All</span>
          <small className="text-[13px] text-charcoal/50">{counts.total}</small>
        </label>
        {ACTIVE_LOCATIONS.map((l) => (
          <label key={l} className={row}>
            <input type="checkbox" checked={locs.includes(l)} onChange={() => toggleIn("location", locs, l)} className={box} />
            <span className="min-w-0 flex-1">{l}</span>
            <small className="text-[13px] text-charcoal/50">{counts.loc[l] || 0}</small>
          </label>
        ))}
      </Fs>

      {counts.vendors.length > 0 && (
        <Fs title="Vendor">
          {counts.vendors.map(([v, n]) => (
            <label key={v} className={row}>
              <input type="checkbox" checked={vendors.includes(v)} onChange={() => toggleIn("vendor", vendors, v)} className={box} />
              <span className="min-w-0 flex-1">{v}</span>
              <small className="text-[13px] text-charcoal/50">{n}</small>
            </label>
          ))}
        </Fs>
      )}

      <Fs title="Property type">
        {counts.types.map(([t, n]) => (
          <label key={t} className={row}>
            <input type="checkbox" checked={types.includes(t)} onChange={() => toggleType(t)} className={box} />
            <span className="min-w-0 flex-1">{t}</span>
            <small className="text-[13px] text-charcoal/50">{n}</small>
          </label>
        ))}
      </Fs>

      {full && (
        <Fs title="Price">
          <PriceRangeSlider
            min={0}
            max={sliderMax}
            step={Math.max(500, Math.ceil(sliderMax / 200 / 500) * 500)}
            value={{
              min: Number(filters.minPrice) || 0,
              max: filters.maxPrice ? Number(filters.maxPrice) : sliderMax,
            }}
            onChange={(v) => {
              set("minPrice", v.min > 0 ? String(v.min) : "");
              set("maxPrice", v.max < sliderMax ? String(v.max) : "");
            }}
          />
          <p className="mt-1 text-xs text-charcoal/50">
            {counts.priced} with a price · {counts.total - counts.priced} on request
            {(filters.minPrice || filters.maxPrice) ? " (hidden while filtering)" : ""}
          </p>
        </Fs>
      )}

      <Fs title="Facilities">
        <label className={row}>
          <input
            type="checkbox"
            checked={filters.parking === "yes"}
            onChange={(e) => set("parking", e.target.checked ? "yes" : "")}
            className={box}
          />
          <span className="flex-1">Parking</span>
        </label>
        <label className={row}>
          <input
            type="checkbox"
            checked={!!filters.featuredOnly}
            onChange={(e) => set("featuredOnly", e.target.checked)}
            className={box}
          />
          <span className="flex-1">Featured only</span>
        </label>
      </Fs>

      {active > 0 && (
        <button type="button" onClick={clear} className="min-h-[44px] text-[15px] font-semibold underline underline-offset-4">
          Clear filters
        </button>
      )}
    </div>
  );
}

/* ============================================================ */
/** URL query → filters (keeps /listings links shareable, e.g. ?propertyType=Chalet). */
function paramsToFilters(params) {
  const f = { ...defaultFilters };
  for (const key of Object.keys(defaultFilters)) {
    const v = params.get(key);
    if (v !== null) f[key] = key === "featuredOnly" ? v === "true" || v === "1" : v;
  }
  return f;
}

/**
 * Shared search + filters + property grid.
 * Home: withHero. Properties page: no hero, filters kept in the URL.
 */
export default function PropertyBrowser({ withHero = true, syncUrl = false, title = "Featured Properties" }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { saved } = useSaved();
  const savedOnly = syncUrl && searchParams.get("saved") === "1";
  const navigate = useNavigate();
  const { user, role } = useAuth();
  const { full } = useFullAccess();
  const { properties, loading } = useProperties();
  // v35: select properties → one offer; paste a client's message → matching homes
  const canOffer = role === "admin" || role === "agent";
  const flow = useOfferFlow({ onSent: () => setPicking(false) });
  useRequestPaste(canOffer && full, flow.ask);
  // the chat assistant opens the Smart Finder with this event
  useEffect(() => {
    if (!canOffer || !full) return undefined;
    const open = () => flow.ask();
    window.addEventListener("open-smart-finder", open);
    if (sessionStorage.getItem("rb_open_finder")) { sessionStorage.removeItem("rb_open_finder"); open(); }
    return () => window.removeEventListener("open-smart-finder", open);
  }, [canOffer, full, flow.ask]);
  const [picking, setPicking] = useState(false);
  const selected = useSelected();
  const inSel = useMemo(() => new Set(selected), [selected]);
  const selectedList = useMemo(() => { const m = new Map(properties.map((p) => [p.id, p])); return selected.map((id) => m.get(id)).filter(Boolean); }, [selected, properties]);
  const pick = (id) => {
    if (inSel.has(id)) return removeSelected(id);
    if (selected.length >= MAX_SELECTED) return alert(`At most ${MAX_SELECTED} properties at once.`);
    addSelected([id]);
  };
  useEffect(() => {
    if (!picking) return;
    const k = (e) => { if (e.key === "Escape" && !document.querySelector("[role=dialog]")) setPicking(false); };
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [picking]);

  const [filters, setFilters] = useState(() => (syncUrl ? paramsToFilters(searchParams) : { ...defaultFilters }));
  // Arriving with a new query string (category link, navbar…) re-applies it
  const qs = searchParams.toString();
  useEffect(() => {
    if (syncUrl) setFilters(paramsToFilters(searchParams));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qs]);
  // Keep the URL in step with the filters (only non-default values)
  useEffect(() => {
    if (!syncUrl) return;
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => { if (v && v !== defaultFilters[k]) params.set(k, String(v)); });
    if (savedOnly) params.set("saved", "1");
    if (params.toString() !== qs) setSearchParams(params, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);
  const set = (k, v) => setFilters((f) => ({ ...f, [k]: v }));
  const toggleType = (t) =>
    setFilters((f) => {
      const cur = f.propertyType ? f.propertyType.split(",") : [];
      const next = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t];
      return { ...f, propertyType: next.join(",") };
    });
  const clear = () => setFilters({ ...defaultFilters, sort: filters.sort });

  const [view, setView] = useState(() => localStorage.getItem("sp_view") || "grid");
  const switchView = (v) => { setView(v); localStorage.setItem("sp_view", v); if (["compact", "map", "table"].includes(v)) setPicking(false); };
  const cardOf = (p, variant) => (picking ? (
    <div key={p.id} role="checkbox" tabIndex={0} aria-checked={inSel.has(p.id)} aria-label={`Select ${p.title}`} className="pickwrap"
      onClick={() => pick(p.id)} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); pick(p.id); } }}>
      <PropertyCard property={p} variant={variant} />
      <span className="seltick" aria-hidden="true"><Ic n="tick" /></span>
    </div>
  ) : <PropertyCard key={p.id} property={p} variant={variant} />);
  const [drawer, setDrawer] = useState(false);
  const staysRef = useRef(null);
  const toStays = () => staysRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  /* ---------- results ---------- */
  const results = useMemo(() => {
    const list = filterProperties(properties, filters);
    return savedOnly ? list.filter((p) => saved.includes(p.id)) : list;
  }, [properties, filters, savedOnly, saved]);
  const [shown, setShown] = useState(PAGE);
  const moreRef = useRef(null);
  useEffect(() => { setShown(PAGE); }, [results]);
  useEffect(() => {
    const el = moreRef.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setShown((n) => n + PAGE), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [shown, results, view]);

  const visible = useMemo(() => properties.filter((p) => !isHidden(p)), [properties]);
  const counts = useMemo(() => {
    const loc = {};
    const types = {};
    const vendors = {};
    const stages = {};
    for (const p of visible) {
      const g = stageGroup(p.stage);
      stages[g] = (stages[g] || 0) + 1;
      const v = vendorOf(p);
      if (v) vendors[v] = (vendors[v] || 0) + 1;
      for (const l of ACTIVE_LOCATIONS) {
        if (matchesLocation(p, l)) loc[l] = (loc[l] || 0) + 1;
      }
      if (p.propertyType) types[p.propertyType] = (types[p.propertyType] || 0) + 1;
    }
    return {
      total: visible.length,
      priced: visible.filter((p) => priceOf(p) > 0).length,
      loc,
      types: Object.entries(types).sort((a, b) => b[1] - a[1]),
      vendors: Object.entries(vendors).sort((a, b) => a[0].localeCompare(b[0])),
      stages,
    };
  }, [visible]);

  const sliderMax = useMemo(
    () => Math.ceil(Math.max(10000, ...properties.map(priceOf)) / 10000) * 10000,
    [properties]
  );

  const active =
    ["location", "vendor", "propertyType", "minPrice", "maxPrice", "parking", "bedrooms", "bathrooms", "guests", "congressWalk"].filter((k) => filters[k]).length +
    (filters.featuredOnly ? 1 : 0);

  /* ---------- live search suggestions ---------- */
  const [focused, setFocused] = useState(false);
  const searchRef = useRef(null);
  const formRef = useRef(null);
  useEffect(() => {
    const off = (e) => {
      if (e.target.closest?.("[data-keep-search]")) return; // e.g. the Add-to-Delegation popup
      if (searchRef.current && !searchRef.current.contains(e.target)) setFocused(false);
    };
    document.addEventListener("mousedown", off);
    document.addEventListener("touchstart", off);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("touchstart", off); };
  }, []);
  const suggestions = useMemo(() => findProperties(visible, filters.keyword), [filters.keyword, visible]);
  // 📷 Photo search — upload a picture → the property that has this photo
  const [photo, setPhoto] = useState(null); // { name, preview, ids, busy, error }
  const photoInput = useRef(null);
  const pickPhoto = async (file) => {
    if (!file) return;
    const preview = URL.createObjectURL(file);
    set("keyword", "");
    setFocused(true);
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
    const byId = new Map(visible.map((p) => [p.id, p]));
    return photo.ids.map((id) => byId.get(id)).filter(Boolean);
  }, [photo, visible]);
  // v35: a picture dropped on the search box, or pasted while it is open, starts the photo search
  const [dragging, setDragging] = useState(false);
  const imageOf = (dt) => [...(dt?.files || [])].find((f) => f.type.startsWith("image/"));
  const showDrop = !!user && focused && (filters.keyword.trim().length > 0 || !!photo);

  const photos = usePhotos();
  const [look, setLook] = useCardLook();
  /* ---------- hero slideshow (featured properties, signed-in only) ---------- */
  const featured = useMemo(
    () => visible.filter((p) => p.featured && p.gallery?.length).slice(0, 4),
    [visible]
  );
  const [slide, setSlide] = useState(0); // 0 = default mountain photo
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || featured.length === 0) return;
    const t = setTimeout(() => setSlide((s) => (s + 1) % (featured.length + 1)), 5500);
    return () => clearTimeout(t);
  }, [slide, paused, featured.length]);
  const current = slide > 0 ? featured[slide - 1] : null;

  return (
    <>
      {/* ================= HERO ================= */}
      <section className={`relative pb-2 ${withHero ? "" : "pt-4 md:pt-6"}`}>
        {withHero && (
        <div className="relative mx-3 grid min-h-[min(430px,54svh)] items-end overflow-hidden rounded-[24px] bg-[#1c1b1a] text-white md:mx-[14px] md:min-h-[min(760px,calc(100svh-190px))] md:rounded-[30px]">
          {/* background photos */}
          <div className="absolute inset-0">
            <img src={HERO} alt="" className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[1300ms] ${slide === 0 ? "opacity-100" : "opacity-0"}`} style={{ objectPosition: "50% 45%" }} />
            {featured.map((p, i) => (
              <img
                key={p.id}
                src={imgUrl(p.gallery[0], 2000)}
                alt=""
                loading="lazy"
                className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[1300ms] ${slide === i + 1 ? "opacity-100" : "opacity-0"}`}
              />
            ))}
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(90deg,#14120fc4,#14120f8f 55%,#14120f3d 80%),linear-gradient(#14120f00 42%,#14120fb3)",
              }}
            />
          </div>

          <div className="relative grid grid-cols-1 items-end gap-6 px-5 pb-16 pt-8 text-left md:grid-cols-[minmax(0,1fr)_auto] md:gap-8 md:px-[clamp(22px,4.6vw,76px)] md:pb-32 md:pt-14">
            <div className="flex animate-fadeUp flex-col items-start">
              <h1 className="text-[clamp(40px,12.4vw,56px)] font-extrabold leading-[0.98] tracking-[-0.04em] md:text-[clamp(44px,7.2vw,108px)]">
                Find your stay.
              </h1>
              <p className="mt-2.5 max-w-[30ch] text-base font-medium md:mt-[18px] md:text-[clamp(16px,1.4vw,20px)]">
                Homes, apartments, chalets and stays across Switzerland.
              </p>
              {/* Visitors: register (admin approves) or sign in */}
              {!user && (
                <div className="mt-6 flex flex-wrap justify-start gap-3">
                  <Link
                    to="/agent/signup"
                    className="inline-flex min-h-[50px] items-center rounded-full bg-gold px-8 text-[15px] font-bold text-charcoal transition hover:bg-[#c7a25c]"
                  >
                    Register
                  </Link>
                  <Link
                    to="/agent/login"
                    className="inline-flex min-h-[50px] items-center rounded-full border border-white/60 px-8 text-[15px] font-bold text-white transition hover:bg-white hover:text-charcoal"
                  >
                    Sign In
                  </Link>
                </div>
              )}
            </div>

            {featured.length > 0 && (
              <div className="grid min-w-0 justify-items-start gap-3.5 md:justify-items-end">
                {/* v35: the featured property as a card (computers) */}
                {(() => {
                  const p = current || featured[0], km = congressKm(p);
                  return (
                    <div key={p.id} className="hcard group">
                      <button type="button" className="hcpic" onClick={() => photos.view({ property: p })} aria-label={`See the photos of ${p.title}`}><img src={imgUrl(p.gallery[0], 800)} alt="" /><i><Ic n="grid" />Photos</i></button>
                      <Link to={`/property/${p.slug}`} className="hcin">
                        <b>{p.title}</b>
                        <small>{[p.location, Number(p.bedrooms) > 0 && plural(Number(p.bedrooms), "bedroom"), km != null && `${walkMin(km)} min walk to Congress`].filter(Boolean).join(" · ")}</small>
                      </Link>
                      <StageBadge stage={p.stage || "available"} id={p.id} className="absolute left-3 top-3" />
                    </div>
                  );
                })()}
                <div className="flex min-h-[44px] items-center gap-2.5 min-[961px]:order-last">
                  {current && (
                    <Link
                      to={`/property/${current.slug}`}
                      className="flex min-h-[44px] min-w-0 items-center gap-3 rounded-full bg-[#141311b8] min-[961px]:hidden py-1.5 pl-5 pr-4 text-[15px] text-white"
                    >
                      <b className="truncate">{current.title}</b>
                      <ChevronRight className="h-4 w-4 shrink-0" />
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => setPaused((v) => !v)}
                    aria-label={paused ? "Play changing backgrounds" : "Pause changing backgrounds"}
                    className="grid h-11 w-11 place-items-center rounded-full bg-[#1413118c] text-white"
                  >
                    {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  </button>
                </div>
                <div className="flex gap-2 pt-1 md:gap-2.5" role="group" aria-label="Featured properties">
                  {featured.map((p, i) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSlide(i + 1)}
                      aria-label={`Show ${p.title}`}
                      aria-pressed={slide === i + 1}
                      className={`h-[50px] w-[68px] overflow-hidden rounded-xl border-2 transition md:h-[66px] md:w-[92px] md:rounded-[14px] ${
                        slide === i + 1 ? "-translate-y-1 border-gold opacity-100" : "border-white/45 opacity-80 hover:opacity-100"
                      }`}
                    >
                      <img src={imgUrl(p.gallery[0], 300)} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        )}

        {/* ================= FIND YOUR STAY (floating card) =================
            Visitors see it, but it does not search for them: no live results,
            and More filters just opens the sign-in page. Filters apply as soon
            as they change; there is no separate Search button. */}
        <form
          ref={formRef}
          onSubmit={(e) => {
            e.preventDefault();
            setFocused(false);
            if (!user) { navigate("/agent/login"); return; } // private site: sign in first
            toStays();
          }}
          aria-label="Find your stay"
          onPaste={(e) => { const f = user && imageOf(e.clipboardData); if (f) { e.preventDefault(); pickPhoto(f); } }}
          onDragOver={(e) => { if (user && [...(e.dataTransfer?.types || [])].includes("Files")) { e.preventDefault(); setDragging(true); } }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { setDragging(false); if (!user || !e.dataTransfer?.files?.length) return; e.preventDefault(); const f = imageOf(e.dataTransfer); if (f) pickPhoto(f); }}
          className={`${dragging ? "outline-dashed outline-[3px] outline-offset-4 outline-gold" : ""} relative z-10 mx-auto ${withHero ? "-mt-[42px] md:-mt-[86px]" : ""} w-[calc(100%-40px)] max-w-[1180px] animate-fadeUp rounded-[24px] border border-[#e0dbd0] bg-[#fcfbf7] px-2.5 pb-1.5 pt-2.5 shadow-[0_18px_50px_#1a1a1a26] md:w-[min(1180px,calc(100%-64px))] md:rounded-[26px] md:px-3 md:pt-3`}
        >
          <div className="grid grid-cols-2 items-stretch lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,.9fr)_minmax(0,.9fr)_auto]">
            {/* Search with live results */}
            <div ref={searchRef} className="relative col-span-2 lg:col-span-1">
              <Cell label="Search">
                <input
                  type="search"
                  value={filters.keyword}
                  onChange={(e) => { set("keyword", e.target.value); setFocused(true); if (photo) setPhoto(null); }}
                  onFocus={() => {
                    setFocused(true);
                    // Bring the search card up under the navbar so the results have the whole screen
                    if (user) {
                      const el = formRef.current;
                      if (el) {
                        const top = el.getBoundingClientRect().top + window.scrollY - (window.innerWidth >= 768 ? 96 : 70);
                        window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
                      }
                    }
                  }}
                  onKeyDown={(e) => { if (e.key === "Escape") setFocused(false); }}
                  autoComplete="off"
                  maxLength={80}
                  placeholder="Name, street, type, vendor or ID"
                  className={`${cellInput} ${user ? "pr-10" : ""}`}
                />
              </Cell>
              {/* 📷 search by photo */}
              {user && (
                <>
                  <input ref={photoInput} type="file" accept="image/*" className="hidden"
                    onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ""; }} />
                  <button
                    type="button"
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); photoInput.current?.click(); }}
                    title="Search by photo: click, paste or drop a picture"
                    aria-label="Search by photo"
                    className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full border border-[#e0dbd0] bg-white text-charcoal transition hover:border-gold hover:text-gold"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                </>
              )}
              {/* Same results box as the navbar search: list + hover preview
                  (Add to Delegation / PDF / View) + Download all as PDF */}
              {showDrop && (
                <div className="absolute left-0 right-0 top-full z-30 mt-2 flex h-[calc(100dvh-230px)] min-h-[320px] flex-col overflow-hidden rounded-[22px] border border-[#e0dbd0] bg-[#fcfbf7] text-left shadow-[0_18px_50px_#1a1a1a40] lg:right-auto lg:w-[min(1154px,calc(100vw-90px))]">
                  {photo && !filters.keyword.trim() ? (
                    <>
                      <div className="flex shrink-0 items-center gap-3 border-b border-[#e0dbd0] px-4 py-2.5">
                        <img src={photo.preview} alt="" className="h-10 w-14 rounded-lg object-cover" />
                        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-charcoal">
                          {photo.busy ? "Looking for this photo…" : photo.error ? photo.error
                            : photoResults.length ? `Found in ${photoResults.length} ${photoResults.length === 1 ? "property" : "properties"}`
                            : "No property has this photo."}
                        </p>
                        <button type="button" onClick={() => { setPhoto(null); setFocused(false); }} className="text-xs font-bold text-charcoal/55 hover:text-charcoal">Clear</button>
                      </div>
                      {!photo.busy && !photo.error && photoResults.length > 0 && (
                        <SearchResults results={photoResults} q={`photo:${photo.name}`} onClose={() => setFocused(false)} />
                      )}
                    </>
                  ) : (
                  <SearchResults
                    results={suggestions}
                    q={filters.keyword}
                    onClose={() => setFocused(false)}
                    emptyText={loading ? "Loading properties…" : undefined}
                    headerAction={suggestions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => { setFocused(false); toStays(); }}
                        className="inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-full border border-[#b5ad9d] bg-white px-3 text-[13.5px] font-semibold text-charcoal transition hover:border-charcoal"
                      >
                        View all<span className="hidden sm:inline">&nbsp;{suggestions.length}</span>
                      </button>
                    )}
                  />
                  )}
                </div>
              )}
            </div>

            <Cell as="div" label="Location" className="lg:before:absolute lg:before:left-0 lg:before:top-[22%] lg:before:h-[56%] lg:before:border-l lg:before:border-[#e0dbd0]">
              <MultiSelectCombo
                label="Location"
                value={filters.location}
                onChange={(v) => set("location", v)}
                options={ACTIVE_LOCATIONS.map((l) => ({ value: l, count: counts.loc[l] || 0 }))}
                searchPlaceholder="Search locations…"
                buttonClassName="h-[26px] text-base font-medium leading-[26px] text-charcoal"
              />
            </Cell>

            <Cell label="Bedrooms" className="lg:before:absolute lg:before:left-0 lg:before:top-[22%] lg:before:h-[56%] lg:before:border-l lg:before:border-[#e0dbd0]">
              <select value={filters.bedrooms} onChange={(e) => set("bedrooms", e.target.value)} className={`${cellInput} cursor-pointer appearance-none pr-5`}>
                <BedOptions value={filters.bedrooms} />
              </select>
            </Cell>

            {/* phones: Bathrooms here (on wider screens it sits in the second row); Vendor always in the first row */}
            <Cell label="Bathrooms" className="md:hidden">
              <select value={filters.bathrooms} onChange={(e) => set("bathrooms", e.target.value)} className={`${cellInput} cursor-pointer appearance-none pr-5`}>
                <option value="" hidden={!filters.bathrooms}>Any</option>
                {N25.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </Cell>
            <Cell as="div" label="Vendor" className="lg:before:absolute lg:before:left-0 lg:before:top-[22%] lg:before:h-[56%] lg:before:border-l lg:before:border-[#e0dbd0]">
              <MultiSelectCombo
                label="Vendor"
                value={filters.vendor}
                onChange={(v) => set("vendor", v)}
                options={counts.vendors.map(([v, n]) => ({ value: v, count: n }))}
                searchable={false}
                buttonClassName="h-[26px] text-base font-medium leading-[26px] text-charcoal"
              />
            </Cell>

            {/* v30: one gold Search button at the end of the first row */}
            <div className="col-span-2 flex items-center gap-2 p-1 lg:col-span-1 lg:p-0">
              <button type="submit"
                className="inline-flex h-[52px] w-full items-center justify-center gap-2.5 rounded-[18px] bg-gold px-[30px] text-[15px] font-bold text-charcoal transition hover:bg-[#c7a25c] lg:h-[68px] lg:w-auto">
                <Search className="h-[18px] w-[18px]" /> Search
              </button>
              {/* client, 26 Dec: guided planner next to the normal search */}
              {canOffer && full && (
                <button type="button" onClick={() => flow.ask()} title="Plan the accommodation for a delegation, question by question"
                  className="inline-flex h-[52px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-[18px] bg-charcoal px-5 text-[15px] font-bold text-white transition hover:bg-black lg:h-[68px] lg:w-auto">
                  <Ic n="ask" className="h-5 w-5 fill-none stroke-gold stroke-2" /> Smart Finder
                </button>
              )}
            </div>
          </div>

          <div className="mt-1 flex flex-wrap items-center justify-center gap-x-[26px] gap-y-0.5 px-0 pb-1 pt-0.5 md:mt-3 md:justify-start md:border-t md:border-[#e0dbd0] md:px-5 md:pt-1.5">
            <div className="hidden flex-wrap items-center gap-x-[26px] md:flex">
              <Opt label="Bathrooms" value={filters.bathrooms} onChange={(v) => set("bathrooms", v)}>
                <option value="" hidden={!filters.bathrooms}>Any</option>
                {N25.map((n) => <option key={n} value={n}>{n}</option>)}
              </Opt>
              <Opt label="Walk to Congress" value={filters.congressWalk} onChange={(v) => set("congressWalk", v)}>
                <option value="" hidden={!filters.congressWalk}>Any</option>
                {WALK_OPTS.map((m) => <option key={m} value={m}>{`≤ ${m} min`}</option>)}
              </Opt>
              <label className="flex min-h-[38px] items-center gap-2 rounded-full border border-[#e0dbd0] px-3.5 text-sm">
                <ArrowUpDown className="h-4 w-4 text-charcoal/60" />
                <select value={filters.sort} onChange={(e) => set("sort", e.target.value)} aria-label="Sort by"
                  className="max-w-[190px] cursor-pointer border-0 bg-transparent py-0 pl-0 pr-6 text-sm font-semibold text-charcoal outline-none focus:ring-0 focus-visible:!ring-0 focus-visible:!ring-offset-0">
                  {sortOptions.map((o) => <option key={o.value} value={o.value}>{o.value === "latest" ? "Best match" : o.label}</option>)}
                </select>
              </label>
            </div>
            <button
              type="button"
              onClick={() => (user ? setDrawer(true) : navigate("/agent/login"))}
              className="flex min-h-[44px] items-center justify-center gap-2 px-2 text-sm font-semibold hover:underline hover:underline-offset-4 md:ml-auto md:px-0"
            >
              <SlidersHorizontal className="h-[18px] w-[18px]" />
              More filters
              {active > 0 && (
                <b className="min-w-[20px] rounded-full bg-charcoal px-1.5 text-center text-xs leading-5 text-white">{active}</b>
              )}
            </button>
          </div>
        </form>
      </section>

      {photos.ui}
      {withHero && user && role !== "vendor" && <ServiceRow />}

      {/* Properties page opened without login: just a private notice */}
      {!withHero && !user && (
        <section className="mx-auto max-w-md px-5 py-16 text-center">
          <h1 className="text-3xl font-extrabold tracking-[-0.03em]">Private</h1>
          <p className="mt-3 text-charcoal/60">Properties are only for invited agents and the admin team.</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link to="/agent/signup" className="inline-flex min-h-[48px] items-center rounded-full bg-gold px-7 font-bold text-charcoal hover:bg-[#c7a25c]">Register</Link>
            <Link to="/agent/login" className="inline-flex min-h-[48px] items-center rounded-full bg-charcoal px-7 font-bold text-white hover:bg-gold">Sign In</Link>
          </div>
        </section>
      )}

      {/* ================= STAYS (signed-in only — the site is private) ================= */}
      {user && (
      <section ref={staysRef} id="stays" className={`mx-auto w-full max-w-[1288px] scroll-mt-[78px] px-5 pb-11 pt-10 md:px-6 md:pb-24 ${withHero ? "md:pt-16" : "md:pt-12"}`}>
        <div className="mb-[18px] flex items-end justify-between gap-4 md:mb-7">
          <div className="min-w-0">
            <h2 className="text-[clamp(26px,3vw,38px)] font-bold tracking-[-0.025em]">{savedOnly ? "Saved Properties" : title}</h2>
            <span className="mt-3 block h-[2px] w-16 bg-gold" />
            <span className="mt-2.5 block whitespace-nowrap text-[15px] font-medium text-[#625d54] md:text-base">
              {loading ? "Loading…" : `${results.length} ${results.length === 1 ? "property" : "properties"}`}
            </span>
          </div>
          {canOffer && !loading && (
            <div className="v35 flex shrink-0 gap-2">
              <button type="button" className="vpill selbtn lg:!hidden" aria-pressed={view === "compact"} onClick={() => switchView(view === "compact" ? "grid" : "compact")}><Ic n="compact" /><span>Compact</span></button>
              {!["compact", "map", "table"].includes(view) && (
                <button type="button" className="vpill selbtn" aria-pressed={picking} onClick={() => setPicking(!picking)}><Ic n="pick" /><span>{picking ? "Done" : "Select"}</span></button>
              )}
            </div>
          )}
        </div>

        <div className={view === "table" ? "" : "lg:grid lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start lg:gap-11"}>
          <aside className={`hidden ${view === "table" ? "" : "lg:block"}`} aria-label="Filters">
            <FilterPanel
              filters={filters} set={set} toggleType={toggleType} counts={counts}
              full={full} sliderMax={sliderMax} clear={clear} active={active}
              onShowMap={() => { switchView("map"); toStays(); }}
            />
          </aside>

          <div className="min-w-0">
            {/* Filters · Sort · Layout */}
            <div className="mb-[22px] flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setDrawer(true)}
                className={`inline-flex min-h-[46px] flex-none items-center gap-2 rounded-full border border-[#b5ad9d] bg-[#fcfbf7] px-[17px] text-sm font-semibold hover:border-charcoal ${view === "table" ? "" : "lg:hidden"}`}
              >
                <SlidersHorizontal className="h-[18px] w-[18px]" />
                Filters
                {active > 0 && <b className="min-w-[20px] rounded-full bg-[#765920] px-1 text-center text-xs leading-5 text-white">{active}</b>}
              </button>
              <label className={`${view === "compact" || view === "table" ? "hidden" : "flex"} min-w-0 flex-1 items-center gap-2.5 rounded-full border border-[#b5ad9d] bg-[#fcfbf7] pl-[18px] pr-2 text-sm font-semibold text-charcoal/60 focus-within:border-charcoal lg:max-w-xs lg:flex-none`}>
                Sort by
                <select
                  value={filters.sort}
                  onChange={(e) => set("sort", e.target.value)}
                  className="min-h-[44px] min-w-0 flex-1 cursor-pointer truncate border-0 bg-transparent py-0 pl-1.5 text-sm font-semibold text-charcoal outline-none focus:ring-0 focus-visible:!ring-0 focus-visible:!ring-offset-0"
                >
                  {sortOptions.map((o) => <option key={o.value} value={o.value}>{o.value === "latest" ? "Default" : o.label}</option>)}
                </select>
              </label>
              <button
                type="button"
                onClick={() => switchView(view === "map" ? "grid" : "map")}
                aria-pressed={view === "map"}
                className="inline-flex min-h-[46px] flex-none items-center gap-2 rounded-full border border-[#b5ad9d] bg-[#fcfbf7] px-[15px] text-sm font-semibold hover:border-charcoal lg:hidden"
              >
                {view === "map" ? <LayoutGrid className="h-[18px] w-[18px]" /> : <MapIcon className="h-[18px] w-[18px]" />}
                {view === "map" ? "List" : "Map"}
              </button>
              <div className="ml-auto hidden rounded-full bg-mist p-1 lg:flex" role="group" aria-label="Layout">
                {[["list", ListIcon, "List"], ["grid", LayoutGrid, "Grid"], ["compact", AlignJustify, "Compact"], ...(role === "admin" ? [["table", Table2, "Table"]] : []), ["map", MapIcon, "Map"]].map(([v, Icon, t]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => switchView(v)}
                    aria-pressed={view === v}
                    className={`flex min-h-[40px] items-center gap-2 rounded-full px-4 text-sm font-semibold ${view === v ? "bg-[#fcfbf7] shadow-[0_1px_5px_#0002]" : ""}`}
                  >
                    <Icon className="h-[17px] w-[17px]" /> {t}
                  </button>
                ))}
              </div>
            </div>
            {(view === "grid" || view === "list") && (
              <div className="v35"><div className="clpick" role="group" aria-label="Card layout"><span>Card layout</span>
                {[["1", "Side by side"], ["2", "One line"], ["3", "Columns"]].map(([k, t]) => <button key={k} type="button" aria-pressed={look === k} onClick={() => setLook(k)}><b>{k}</b><i>{t}</i></button>)}
              </div></div>
            )}

            {/* Results */}
            {!user ? (
              <div className="flex flex-wrap items-center justify-between gap-[18px] rounded-[20px] bg-charcoal px-[30px] py-[26px] text-white">
                <div>
                  <h3 className="mb-1.5 text-[22px] font-bold">See prices and photos</h3>
                  <p className="text-white/80">They are shown to registered agents. Log in or register to open them.</p>
                </div>
                <Link to="/agent/login" className="rounded-full bg-white px-[30px] py-[15px] text-[15px] font-bold text-charcoal transition hover:bg-gold hover:text-white">
                  Log in
                </Link>
              </div>
            ) : loading ? (
              <div className="grid grid-cols-1 gap-x-9 gap-y-10 sm:grid-cols-2 lg:gap-y-16">
                {Array.from({ length: 6 }).map((_, i) => <PropertyCardSkeleton key={i} />)}
              </div>
            ) : results.length === 0 ? (
              <div className="grid justify-items-center gap-[18px] rounded-[20px] bg-mist px-6 py-14 text-center font-medium">
                <p>No properties match these choices.</p>
                <button type="button" onClick={clear} className="rounded-full bg-charcoal px-[30px] py-[15px] text-[15px] font-bold text-white hover:bg-gold">
                  Clear everything
                </button>
              </div>
            ) : view === "map" ? (
              <PropertyMap properties={results} showPrice={full} />
            ) : view === "table" && role === "admin" ? (
              <PropertyTable rows={results} />
            ) : view === "compact" ? (
              <CompactList properties={results} all={visible} />
            ) : view === "list" ? (
              <div className="space-y-5">
                {results.slice(0, shown).map((p) => cardOf(p, "list"))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-x-9 gap-y-10 sm:grid-cols-2 lg:gap-y-16">
                {results.slice(0, shown).map((p) => cardOf(p, "grid"))}
              </div>
            )}

            {user && !loading && !["map", "compact", "table"].includes(view) && shown < results.length && (
              <div ref={moreRef} className="v35">
                <div className="gmore">
                  <p>Showing {shown} of {results.length} properties</p>
                  <button type="button" onClick={() => setShown((n) => n + PAGE)} className="vpill">Show {Math.min(PAGE, results.length - shown)} more</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
      )}

      {canOffer && !flow.open && !showDrop && (picking || (view === "compact" && selectedList.length > 0)) && (
        <SelectBar list={selectedList} onSend={() => flow.send()} onOff={picking ? () => setPicking(false) : null} />
      )}
      {flow.ui}

      {/* ================= FILTER DRAWER (phones / tablets / More filters) ================= */}
      {drawer && user && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#0b171c99] md:items-center" onClick={() => setDrawer(false)}>
          <div
            role="dialog"
            aria-label="Filters"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92dvh] w-full overflow-y-auto rounded-t-[26px] bg-[#fcfbf7] px-5 pb-0 pt-5 md:w-[min(560px,calc(100vw-32px))] md:rounded-[20px] md:px-7"
          >
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-2xl font-bold">Filters</h2>
              <button type="button" onClick={() => setDrawer(false)} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full bg-mist">
                <X className="h-5 w-5" />
              </button>
            </div>
            <FilterPanel
              compact
              filters={filters} set={set} toggleType={toggleType} counts={counts}
              full={full} sliderMax={sliderMax} clear={clear} active={0}
            />
            <div className="sticky bottom-0 -mx-5 mt-2 flex items-center justify-between gap-4 border-t border-[#e0dbd0] bg-[#fcfbf7] px-5 py-4 md:-mx-7 md:px-7">
              <button type="button" onClick={clear} className="min-h-[44px] text-[15px] font-semibold underline underline-offset-4">
                Clear all
              </button>
              <button
                type="button"
                onClick={() => { setDrawer(false); toStays(); }}
                className="rounded-full bg-charcoal px-[30px] py-[15px] text-[15px] font-bold text-white hover:bg-gold"
              >
                Show {results.length} {results.length === 1 ? "property" : "properties"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
