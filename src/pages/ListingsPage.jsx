import { useState, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, SlidersHorizontal, ChevronDown, X } from "lucide-react";
import PropertyCard from "../components/PropertyCard.jsx";
import PropertyCardSkeleton from "../components/PropertyCardSkeleton.jsx";
import FilterFields from "../components/FilterFields.jsx";
import PriceRangeSlider from "../components/PriceRangeSlider.jsx";
import EmptyState from "../components/EmptyState.jsx";
import Reveal from "../components/Reveal.jsx";
import { useProperties } from "../hooks/useProperties.js";
import {
  filterProperties,
  defaultFilters,
  getActiveFilterChips,
  sortOptions,
} from "../utils/filterProperties.js";
import { useSaved } from "../context/SavedContext.jsx";
import { LayoutGrid, List as ListIcon } from "lucide-react";
import { Link } from "react-router-dom";
import AddToDelegationButton from "../components/AddToDelegationButton.jsx";

// Map URL query params -> filter object (keeps deep links shareable).
function paramsToFilters(params) {
  const f = { ...defaultFilters };
  for (const key of Object.keys(defaultFilters)) {
    const val = params.get(key);
    if (val !== null) {
      f[key] = key === "featuredOnly" ? val === "true" || val === "1" : val;
    }
  }
  return f;
}

export default function ListingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = useState(() => localStorage.getItem("sp_view") || "grid");
  const switchView = (v) => { setView(v); localStorage.setItem("sp_view", v); };
  const { saved } = useSaved();
  const savedOnly = searchParams.get("saved") === "1";

  const { properties, loading } = useProperties();
  const [filters, setFilters] = useState(() => paramsToFilters(searchParams));
  const [moreOpen, setMoreOpen] = useState(false);
  const resultsRef = useRef(null);

  // Re-sync when arriving via a new query string (e.g. from hero search / navbar).
  useEffect(() => {
    setFilters(paramsToFilters(searchParams));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.toString()]);

  const set = (key, value) => {
    setFilters((prev) => {
      const nextFilters = { ...prev, [key]: value };
      // keep the URL in sync (only non-default values)
      const params = new URLSearchParams();
      Object.entries(nextFilters).forEach(([k, v]) => {
        if (v && v !== defaultFilters[k]) params.set(k, String(v));
      });
      if (savedOnly) params.set("saved", "1");
      setSearchParams(params, { replace: true });
      return nextFilters;
    });
  };

  const clearAll = () => {
    setFilters(defaultFilters);
    setSearchParams(savedOnly ? { saved: "1" } : {}, { replace: true });
  };

  const clearOne = (key) => set(key, defaultFilters[key]);

  const results = useMemo(() => {
    let list = filterProperties(properties, filters);
    if (savedOnly) list = list.filter((p) => saved.includes(p.id));
    return list;
  }, [properties, filters, savedOnly, saved]);

  const chips = getActiveFilterChips(filters);

  // Price slider ceiling = highest available price (CHF 100,000 floor).
  const sliderMax = useMemo(() => {
    const top = Math.max(
      100000,
      ...properties.map((p) => Number(p.numericPrice) || 0)
    );
    return Math.ceil(top / 50000) * 50000;
  }, [properties]);
  const sliderStep = Math.max(500, Math.ceil(sliderMax / 200 / 500) * 500);

  const priceValue = {
    min: Number(filters.minPrice) || 0,
    max: filters.maxPrice ? Number(filters.maxPrice) : sliderMax,
  };

  const handlePrice = (v) => {
    set("minPrice", v.min > 0 ? String(v.min) : "");
    set("maxPrice", v.max < sliderMax ? String(v.max) : "");
  };

  const scrollToResults = () =>
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const selectCls = "field-luxe w-full appearance-none";

  return (
    <>
      {/* Page header */}
      <section className="border-b border-charcoal/[0.06] bg-cloud">
        <div className="container-luxe py-8 text-center sm:py-14">
          <span className="eyebrow">Portfolio</span>
          <h1 className="mt-2 font-serif text-2xl font-semibold text-charcoal sm:text-4xl lg:text-5xl">
            {savedOnly ? "Saved Properties" : "Premium Property Listings"}
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-charcoal/60 sm:text-base">
            {savedOnly
              ? "Your shortlisted residences, kept in one place."
              : "Explore verified luxury properties with advanced search and filters."}
          </p>
        </div>
      </section>

      <section className="container-luxe py-5 sm:py-10">
        {/* ---- Find Your Stay panel ---- */}
        <div className="card-luxe p-5 sm:p-7">
          <h2 className="mb-5 font-serif text-xl font-semibold text-charcoal">
            Find Your Stay
          </h2>

          {/* Name / keyword search */}
          <div className="relative mb-4 flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-gold" />
            <input
              value={filters.keyword}
              onChange={(e) => set("keyword", e.target.value)}
              placeholder="Street, Postcode or Property Type"
              className="field-luxe w-full pl-9"
            />
          </div>

          <div className="mb-5 rounded-xl bg-cloud px-4 py-3">
            <PriceRangeSlider
              min={0}
              max={sliderMax}
              step={sliderStep}
              value={priceValue}
              onChange={handlePrice}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-charcoal/60">
                No. of Bedrooms
              </span>
              <select
                value={filters.bedrooms}
                onChange={(e) => set("bedrooms", e.target.value)}
                className={selectCls}
              >
                <option value="">Any</option>
                {Array.from({ length: 25 }, (_, i) => String(i + 1)).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-charcoal/60">
                No. of Washrooms
              </span>
              <select
                value={filters.bathrooms}
                onChange={(e) => set("bathrooms", e.target.value)}
                className={selectCls}
              >
                <option value="">Any</option>
                {Array.from({ length: 25 }, (_, i) => String(i + 1)).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-charcoal/60">
                Max Guests
              </span>
              <select
                value={filters.guests}
                onChange={(e) => set("guests", e.target.value)}
                className={selectCls}
              >
                <option value="">Any</option>
                {Array.from({ length: 25 }, (_, i) => String(i + 1)).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              onClick={scrollToResults}
              className="btn-gold flex-1 py-3.5 text-base"
            >
              <Search className="h-5 w-5" />
              Search
            </button>
            <button
              onClick={() => setMoreOpen((v) => !v)}
              className="btn-outline py-3.5"
            >
              <SlidersHorizontal className="h-4 w-4" />
              More Filters
              <ChevronDown
                className={`h-4 w-4 transition-transform ${
                  moreOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>

          {moreOpen && (
            <div className="mt-6 border-t border-charcoal/[0.06] pt-6">
              <FilterFields filters={filters} set={set} includeSort={false} />
            </div>
          )}

          {chips.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-charcoal/[0.06] pt-5">
              {chips.map((chip) => (
                <button
                  key={chip.key + chip.label}
                  onClick={() => clearOne(chip.key)}
                  className="group flex items-center gap-1.5 rounded-full bg-cloud px-3 py-1.5 text-xs font-medium text-charcoal transition hover:bg-gold hover:text-white"
                >
                  {chip.label}
                  <X className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
                </button>
              ))}
              <button
                onClick={clearAll}
                className="ml-1 text-xs font-semibold text-gold underline-offset-2 hover:underline"
              >
                Clear all
              </button>
            </div>
          )}
        </div>

        {/* ---- Sort by + results count ---- */}
        <div ref={resultsRef} className="card-luxe mt-5 scroll-mt-24 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center justify-between gap-3">
              <p className="text-base font-bold text-charcoal">
                {results.length} {results.length === 1 ? "Property" : "Properties"}
              </p>
              {/* view toggle sits right beside the count on mobile */}
              <div className="flex overflow-hidden rounded-xl border border-charcoal/10 sm:hidden">
                <button onClick={() => switchView("grid")} aria-label="Grid view"
                  className={`flex h-9 w-9 items-center justify-center transition ${
                    view === "grid" ? "bg-charcoal text-white" : "bg-white text-charcoal/60 hover:text-gold"}`}>
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button onClick={() => switchView("list")} aria-label="List view"
                  className={`flex h-9 w-9 items-center justify-center transition ${
                    view === "list" ? "bg-charcoal text-white" : "bg-white text-charcoal/60 hover:text-gold"}`}>
                  <ListIcon className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              <div className="hidden overflow-hidden rounded-xl border border-charcoal/10 sm:flex">
                <button onClick={() => switchView("grid")} aria-label="Grid view"
                  className={`flex h-10 w-10 items-center justify-center transition ${
                    view === "grid" ? "bg-charcoal text-white" : "bg-white text-charcoal/60 hover:text-gold"}`}>
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button onClick={() => switchView("list")} aria-label="List view"
                  className={`flex h-10 w-10 items-center justify-center transition ${
                    view === "list" ? "bg-charcoal text-white" : "bg-white text-charcoal/60 hover:text-gold"}`}>
                  <ListIcon className="h-4 w-4" />
                </button>
              </div>
              <select
                value={filters.sort}
                onChange={(e) => set("sort", e.target.value)}
                aria-label="Sort by"
                className="field-luxe w-full appearance-none sm:w-44"
              >
                {sortOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value === "latest" ? "Sort by" : o.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* ---- Grid ---- */}
        <div className="mt-6">
          {loading ? (
            <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <PropertyCardSkeleton key={i} />
              ))}
            </div>
          ) : results.length === 0 ? (
            <EmptyState
              onClear={clearAll}
              title={
                savedOnly ? "No saved properties yet" : "No properties found"
              }
              message={
                savedOnly
                  ? "Tap the heart icon on any listing to save it here."
                  : "We couldn't find any listings matching your criteria. Try adjusting or clearing your filters."
              }
            />
          ) : view === "grid" ? (
            <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {results.map((p, i) => (
                <Reveal key={p.id} delay={(i % 3) * 80}>
                  <PropertyCard property={p} />
                </Reveal>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {results.map((p) => {
                const promenade = (p.nearbyPlaces || []).find((n) =>
                  `${n.name}`.toLowerCase().includes("promenade"));
                const congress = (p.nearbyPlaces || []).find((n) =>
                  `${n.name}`.toLowerCase().includes("congress"));
                return (
                  <div key={p.id}
                    className="card-luxe flex flex-wrap items-center gap-4 p-3 transition hover:shadow-card sm:flex-nowrap">
                    <Link to={`/property/${p.slug}`} className="shrink-0">
                      <img loading="lazy" src={p.gallery?.[0]?.url} alt=""
                        className="h-20 w-28 rounded-xl object-cover" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link to={`/property/${p.slug}`}
                        className="block truncate font-serif text-base font-bold text-charcoal hover:text-gold">
                        {p.title}
                      </Link>
                      <p className="truncate text-xs text-charcoal/55">
                        {p.location}{p.propertyType ? ` · ${p.propertyType}` : ""}
                      </p>
                      <p className="mt-0.5 text-[11px] text-charcoal/45">
                        {promenade ? `Promenade ${promenade.distance}` : ""}
                        {promenade && congress ? " · " : ""}
                        {congress ? `Congress ${congress.distance}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-4 text-center text-xs font-bold text-charcoal/70">
                      <span>{p.bedrooms}<span className="block font-normal text-charcoal/45">Beds</span></span>
                      <span>{p.bathrooms}<span className="block font-normal text-charcoal/45">Baths</span></span>
                      {p.maxGuests && (
                        <span>{p.maxGuests}<span className="block font-normal text-charcoal/45">Guests</span></span>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-bold text-charcoal">{p.price}</p>
                    </div>
                    <div className="w-full shrink-0 sm:w-auto">
                      <AddToDelegationButton property={p} variant="button"
                        className="w-full justify-center px-4 py-2 text-xs sm:w-auto" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
