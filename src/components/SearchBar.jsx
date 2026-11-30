import { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useProperties } from "../hooks/useProperties.js";
import {
  Search,
  MapPin,
  Home,
  SlidersHorizontal,
  ChevronDown,
} from "lucide-react";
import { propertyTypes } from "../data/sampleProperties.js";
import { ACTIVE_LOCATIONS as locations } from "../config/locations.js";
import { sortOptions, parseSmartQuery, matchesSmartSpecs, codeSearch } from "../utils/filterProperties.js";
import PriceRangeSlider from "./PriceRangeSlider.jsx";
import { useFullAccess } from "./AgentLock.jsx";

// Defined at module scope so the text input is not remounted on each keystroke.
const Wrap = ({ icon: Icon, children }) => (
  <div className="relative flex items-center">
    <Icon className="pointer-events-none absolute left-3 h-4 w-4 text-gold" />
    {children}
  </div>
);

const Label = ({ children }) => (
  <span className="text-xs font-semibold uppercase tracking-wide text-charcoal/60">
    {children}
  </span>
);

/**
 * Hero "Find Your Stay" panel. On submit it pushes selected filters to
 * /listings via query string. `maxPrice` comes from the highest available
 * property price (CHF 100,000 fallback while data loads).
 */
export default function SearchBar({ maxPrice = 100000, totalCount = 0 }) {
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState("");
  const [location, setLocation] = useState("");
  const [propertyType, setPropertyType] = useState("");
  const [price, setPrice] = useState({ min: 0, max: maxPrice });
  const [bedrooms, setBedrooms] = useState("");
  const [bathrooms, setBathrooms] = useState("");
  const [guests, setGuests] = useState("");
  const [sort, setSort] = useState("latest");
  const [moreOpen, setMoreOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const touchedRef = useRef(false);
  const { properties, loading: propsLoading } = useProperties();
  const { full } = useFullAccess();
  const boxRef = useRef(null);

  // Live suggestions: every word must match name / address / area / type /
  // code (P155) / slug / id — instant result cards while typing.
  const suggestions = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (q.length < 1) return [];
    // Vendor name ("EW") → that vendor's properties; full code ("EW-22") → just that one
    const byCode = codeSearch(
      properties.filter((p) => !((p.visiblePublic === false && !p._forceVisible) || p.archivedAt)),
      q
    );
    if (byCode) return byCode;
    // Smart specs: "2bath", "3 bedrooms", "2bhk 4 guests" are understood
    const specs = parseSmartQuery(q);
    const words = specs.words;
    const scored = [];
    for (const p of properties) {
      if ((p.visiblePublic === false && !p._forceVisible) || p.archivedAt) continue;
      if (!matchesSmartSpecs(p, specs)) continue;
      const hay = `${p.title} ${p.address || ""} ${p.location || ""} ${
        p.propertyType || ""} ${p.propertyCode || ""} ${p.vendorCode || ""} ${p.slug || ""} ${p.id || ""}`.toLowerCase();
      if (!words.every((w) => hay.includes(w))) continue;
      const t = `${p.title}`.toLowerCase();
      scored.push({ p, s: t.startsWith(q) ? 0 : t.includes(q) ? 1 : 2 });
    }
    scored.sort((a, b) => a.s - b.s);
    return scored.map((x) => x.p);
  }, [keyword, properties]);

  // Close only on a genuine outside click or Escape (scrolling never closes it)
  useEffect(() => {
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setFocused(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, []);

  const showDrop = focused && keyword.trim().length >= 1;
  const [hoverId, setHoverId] = useState(null);
  const previewP =
    suggestions.find((p) => p.id === hoverId) || suggestions[0] || null;

  // Preview photos auto-slide every 0.5s
  const [imgIdx, setImgIdx] = useState(0);
  useEffect(() => { setImgIdx(0); }, [previewP?.id]);
  useEffect(() => {
    const n = previewP?.gallery?.length || 0;
    if (!showDrop || n < 2) return;
    const t = setInterval(() => setImgIdx((i) => (i + 1) % n), 500);
    return () => clearInterval(t);
  }, [previewP?.id, showDrop]);

  // When real data arrives, widen the slider to the actual max price —
  // unless the visitor has already adjusted it.
  useEffect(() => {
    if (!touchedRef.current) setPrice({ min: 0, max: maxPrice });
  }, [maxPrice]);

  const step = Math.max(500, Math.ceil(maxPrice / 200 / 500) * 500);

  const handlePrice = (next) => {
    touchedRef.current = true;
    setPrice(next);
  };

  const handleSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (keyword) params.set("keyword", keyword);
    if (location) params.set("location", location);
    if (propertyType) params.set("propertyType", propertyType);
    if (price.min > 0) params.set("minPrice", String(price.min));
    if (price.max < maxPrice) params.set("maxPrice", String(price.max));
    if (bedrooms) params.set("bedrooms", bedrooms);
    if (bathrooms) params.set("bathrooms", bathrooms);
    if (guests) params.set("guests", guests);
    if (sort && sort !== "latest") params.set("sort", sort);
    navigate(`/listings?${params.toString()}`);
  };

  const selectCls = "field-luxe w-full appearance-none";

  return (
    <form
      onSubmit={handleSearch}
      className="w-full rounded-2xl border border-white/40 bg-white/95 p-5 text-left shadow-lift backdrop-blur sm:rounded-3xl sm:p-7"
    >
      <div className="mb-5 flex items-center justify-between gap-2">
        <h2 className="whitespace-nowrap font-serif text-xl font-semibold text-charcoal sm:text-2xl">
          Find Your Stay
        </h2>
        {full && totalCount > 0 && (
          <span className="whitespace-nowrap rounded-full bg-gold/10 px-3 py-1.5 text-xs font-bold text-gold sm:px-3.5 sm:text-sm">
            {totalCount.toLocaleString()} Properties Found
          </span>
        )}
      </div>

      {/* Name / keyword search with instant results */}
      <div ref={boxRef} className="relative mb-4">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-gold" />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onFocus={() => setFocused(true)}
            onInput={() => setFocused(true)}
            onKeyDown={(e) => { if (e.key === "Escape") setFocused(false); }}
            placeholder="Search anything — name, street, area, type or ID…"
            className="field-luxe w-full pl-9"
          />
        </div>

        {showDrop && (
          <div className="mt-3 overflow-hidden rounded-2xl border border-charcoal/10 bg-white shadow-lift">
            {suggestions.length === 0 ? (
              <p className="px-5 py-4 text-sm text-charcoal/50">
                {propsLoading ? "Loading properties…" : `No properties match “${keyword.trim()}”.`}
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_300px]">
                  {/* Hover preview — left side (desktop) */}
                  {previewP && (
                    <div className="hidden border-l border-charcoal/[0.08] bg-cloud/60 p-4 sm:block sm:order-2">
                      {previewP.gallery?.length > 0 && (
                        <div className="relative">
                          <img
                            src={previewP.gallery[imgIdx % previewP.gallery.length]?.url}
                            alt=""
                            className="h-36 w-full rounded-xl object-cover"
                          />
                          {previewP.gallery.length > 1 && (
                            <span className="absolute bottom-1.5 right-2 rounded bg-charcoal/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              {(imgIdx % previewP.gallery.length) + 1}/{previewP.gallery.length}
                            </span>
                          )}
                        </div>
                      )}
                      <p className="mt-3 font-serif text-lg font-bold leading-snug text-charcoal">
                        {previewP.title}
                      </p>
                      <p className="mt-1 text-xs text-charcoal/55">
                        {previewP.location}
                        {previewP.propertyType ? ` · ${previewP.propertyType}` : ""}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold">
                        {previewP.bedrooms != null && (
                          <span className="rounded-full bg-white px-2.5 py-1 text-charcoal/70">
                            {previewP.bedrooms} Beds
                          </span>
                        )}
                        {previewP.bathrooms != null && (
                          <span className="rounded-full bg-white px-2.5 py-1 text-charcoal/70">
                            {previewP.bathrooms} Baths
                          </span>
                        )}
                        {previewP.maxGuests && (
                          <span className="rounded-full bg-white px-2.5 py-1 text-charcoal/70">
                            {previewP.maxGuests} Guests
                          </span>
                        )}
                      </div>
                      {previewP.shortDescription && (
                        <p className="mt-2 text-xs leading-relaxed text-charcoal/55 line-clamp-3">
                          {previewP.shortDescription}
                        </p>
                      )}
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          navigate(`/property/${previewP.slug}`);
                        }}
                        className="btn-gold mt-3 w-full py-2.5 text-xs"
                      >
                        View Property →
                      </button>
                    </div>
                  )}

                  {/* Result cards — right side */}
                  <div className="max-h-96 overflow-y-auto sm:order-1">
                    {suggestions.slice(0, 8).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onMouseEnter={() => setHoverId(p.id)}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          navigate(`/property/${p.slug}`);
                        }}
                        className={`flex w-full items-center gap-3 border-b border-charcoal/[0.06] px-4 py-3 text-left transition ${
                          previewP?.id === p.id ? "bg-gold/10" : "hover:bg-cloud"}`}
                      >
                        {p.gallery?.[0]?.url && (
                          <img loading="lazy" src={p.gallery[0].url} alt=""
                            className="h-12 w-16 shrink-0 rounded-lg object-cover" />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-charcoal">
                            {p.title}
                          </span>
                          <span className="block truncate text-xs text-charcoal/50">
                            {p.location}{p.propertyType ? ` · ${p.propertyType}` : ""}
                            {p.bedrooms ? ` · ${p.bedrooms} bed` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 rounded-full bg-gold/10 px-2.5 py-1 text-[11px] font-bold text-gold">
                          View →
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
                {suggestions.length > 8 && (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      navigate(`/listings?keyword=${encodeURIComponent(keyword.trim())}`);
                    }}
                    className="block w-full bg-charcoal px-4 py-3 text-center text-sm font-bold text-white transition hover:bg-gold"
                  >
                    View all {suggestions.length} results →
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>


      {/* Location — right under the search bar */}
      <label className="mb-4 flex flex-col gap-1.5">
        <Label>Select Location</Label>
        <Wrap icon={MapPin}>
          <select
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="field-luxe pl-9 appearance-none"
          >
            <option value="">All</option>
            {locations.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </Wrap>
      </label>

      {/* Bedrooms / Washrooms / Guests / Sort */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1.5">
          <Label>Bedrooms</Label>
          <select
             value={bedrooms}
             onChange={(e) => setBedrooms(e.target.value)}
             className="field-luxe w-full appearance-none"
           >
             <option value="">Any</option>
             {Array.from({ length: 25 }, (_, i) => String(i + 1)).map((n) => (
               <option key={n} value={n}>{n}</option>
             ))}
           </select>
        </label>

        <label className="flex flex-col gap-1.5">
          <Label>Bathrooms</Label>
          <select
             value={bathrooms}
             onChange={(e) => setBathrooms(e.target.value)}
             className="field-luxe w-full appearance-none"
           >
             <option value="">Any</option>
             {Array.from({ length: 25 }, (_, i) => String(i + 1)).map((n) => (
               <option key={n} value={n}>{n}</option>
             ))}
           </select>
        </label>

        <label className="flex flex-col gap-1.5">
          <Label>Maximum Guests</Label>
          <select
             value={guests}
             onChange={(e) => setGuests(e.target.value)}
             className="field-luxe w-full appearance-none"
           >
             <option value="">Any</option>
             {Array.from({ length: 25 }, (_, i) => String(i + 1)).map((n) => (
               <option key={n} value={n}>{n}</option>
             ))}
           </select>
        </label>

        <label className="flex flex-col gap-1.5">
          <Label>Sort By</Label>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className={selectCls}
          >
            {sortOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.value === "latest" ? "Default" : o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Optional extras: keyword / location / type */}
      <button
        type="button"
        onClick={() => setMoreOpen((v) => !v)}
        className="mt-4 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-charcoal/60 transition hover:text-gold"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        More Filters
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${
            moreOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {moreOpen && (
        <>
        <div className="mt-3 rounded-xl bg-cloud px-4 py-3">
          <PriceRangeSlider
            min={0}
            max={maxPrice}
            step={step}
            value={price}
            onChange={handlePrice}
          />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Wrap icon={Home}>
            <select
              value={propertyType}
              onChange={(e) => setPropertyType(e.target.value)}
              className="field-luxe pl-9 appearance-none"
            >
              <option value="">All Property Types</option>
              {propertyTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </Wrap>
        </div>
        </>
      )}

      <button type="submit" className="btn-gold mt-5 w-full py-4 text-base">
        <Search className="h-5 w-5" />
        Search
      </button>
    </form>
  );
}
