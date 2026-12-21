/**
 * Pure filtering + sorting logic for property listings.
 * Kept framework-agnostic so it can be reused once data comes from Supabase.
 */
import { matchesLocation } from "../config/locations.js";

export const defaultFilters = {
  keyword: "",
  location: "", // comma-separated list -> any match (multi-select)
  vendor: "", // comma-separated vendor prefixes ("EW,STP") -> any match
  propertyType: "",
  minPrice: "",
  maxPrice: "",
  bedrooms: "",
  bathrooms: "",
  guests: "",
  congressWalk: "", // max walking minutes to the Congress Centre ("" = any)
  minSize: "",
  status: "",
  stage: "", // comma list of available,offered,reserved,sold,next (v30 "Status" filter)
  furnished: "",
  parking: "", // "" | "yes" | "no"
  featuredOnly: false,
  sort: "latest",
};

export const sortOptions = [
  { value: "latest", label: "Latest" },
  { value: "congress-asc", label: "Distance from Congress" },
  { value: "promenade-asc", label: "Distance from Promenade 63" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "ratio-desc", label: "Bedrooms / Bathrooms Ratio" },
  { value: "size-desc", label: "Biggest Size" },
  { value: "distance-asc", label: "Nearest to City Center" },
];

/**
 * Smart query parser — understands spec phrases typed into the search box:
 * "2bath", "2 bathrooms", "3bed", "2bedrooms", "2bhk", "4 guests",
 * "2 bed 1 bath davos" … Numbers mean "that many or more".
 * Returns { beds, baths, guests, words } where words = remaining text tokens.
 */
export function parseSmartQuery(raw) {
  let q = String(raw || "").toLowerCase().trim();
  const out = { beds: null, baths: null, guests: null, words: [] };
  const grab = (re, key) => {
    q = q.replace(re, (_, n) => { out[key] = parseFloat(n); return " "; });
  };
  grab(/(\d+(?:\.\d+)?)\s*(?:bedrooms?|beds?|br|bhk)\b/g, "beds");
  grab(/(\d+(?:\.\d+)?)\s*(?:bathrooms?|baths?|washrooms?|wc|bt)\b/g, "baths");
  grab(/(\d+(?:\.\d+)?)\s*(?:guests?|people|persons?|pax)\b/g, "guests");
  out.words = q.split(/\s+/).filter(Boolean);
  return out;
}

/** True when a property satisfies the spec part of a smart query (exact match). */
export function matchesSmartSpecs(p, specs) {
  if (specs.beds != null && (Number(p.bedrooms) || 0) !== specs.beds) return false;
  if (specs.baths != null && (Number(p.bathrooms) || 0) !== specs.baths) return false;
  if (specs.guests != null && (Number(p.maxGuests) || 0) !== specs.guests) return false;
  return true;
}


/* ---------------- Vendor / property-code search ----------------
 * Codes look like "EW-22", "B-292", "STP-003", "J-12".
 *  - Type a vendor name only ("EW", "stp", "B")  → ALL properties of that vendor.
 *  - Type a full code ("EW-22", "ew22", "ew 22", "stp3") → ONLY that property.
 * Returns the matching list, or null when the query is not a code query.
 */
const normCode = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const splitCode = (s) => {
  const m = normCode(s).match(/^([A-Z]+)0*(\d+)$/);
  return m ? { prefix: m[1], num: String(parseInt(m[2], 10)) } : null;
};
const codesOf = (p) => [p.vendorCode, p.propertyCode].filter(Boolean);

/** Vendor prefix of a property ("EW-22" -> "EW"), same rule as the database. */
export const vendorOf = (p) => String(p?.vendorCode || "").split("-")[0].trim().toUpperCase();

/** "a,b" -> ["a","b"] (multi-select filter values). */
export const listOf = (v) => String(v || "").split(",").map((x) => x.trim()).filter(Boolean);

export function codeSearch(properties, keyword) {
  const q = normCode(keyword);
  if (!q) return null;
  const full = splitCode(q);
  if (full) {
    const hits = properties.filter((p) =>
      codesOf(p).some((c) => {
        const x = splitCode(c);
        return x && x.prefix === full.prefix && x.num === full.num;
      })
    );
    if (hits.length) return hits;
  }
  if (/^[A-Z]+$/.test(q)) {
    const hits = properties.filter((p) =>
      codesOf(p).some((c) => splitCode(c)?.prefix === q)
    );
    if (hits.length) return hits;
  }
  return null;
}

/**
 * Comparable price in CHF. Uses numeric_price, or reads the number out of the
 * display price ("CHF 18'500", "18,500 CHF / week"). 0 = price on request.
 */
export function priceOf(p) {
  const n = Number(p?.numericPrice) || 0;
  if (n > 0) return n;
  // first number only, with Swiss/English thousand separators ("18'500", "18,500")
  const m = String(p?.price || "").match(/\d{1,3}(?:[’'., ]\d{3})+|\d+/);
  return m ? Number(m[0].replace(/[^\d]/g, "")) : 0;
}

const hasParking = (parking) =>
  !!parking && !/^(no|none|on-street)/i.test(parking);

/**
 * Count filters are EXACT ("1" matches only 1) unless the value ends with
 * "+" ("3+" matches 3 or more) — same behaviour as the reference site.
 */
const matchCount = (filterVal, actual) => {
  const s = String(filterVal);
  const n = parseInt(s, 10);
  if (Number.isNaN(n)) return true;
  const val = Number(actual) || 0;
  return s.endsWith("+") ? val >= n : val === n;
};

/**
 * Distance (km) from a recorded landmark. Reads the agent-entered
 * nearby-places data ("Congress Centre · 3.5 km", "Promenade 63 · 0.8 km").
 * Properties without the landmark sort last; meters are converted to km.
 */
export function landmarkKm(property, keyword) {
  const entry = (property.nearbyPlaces || []).find((n) =>
    `${n.type || ""} ${n.name || ""}`.toLowerCase().includes(keyword)
  );
  if (!entry || !entry.distance) return Infinity;
  const s = String(entry.distance).toLowerCase().replace(",", ".");
  const num = parseFloat(s);
  if (Number.isNaN(num)) return Infinity;
  // "800 m" style values -> km; anything with "km" (or unitless) stays as-is
  if (!s.includes("km") && /\d\s*m\b/.test(s)) return num / 1000;
  return num;
}

/**
 * Walking minutes to the Congress Centre, same estimate the property cards
 * show (≈12 min per km), from the recorded Congress distance or, failing
 * that, the distance from the centre. null when nothing is recorded.
 */
export function congressWalkMin(property) {
  const entry = (property.nearbyPlaces || []).find((n) =>
    `${n.type || ""} ${n.name || ""}`.toLowerCase().includes("congress")
  );
  const s = String(entry?.distance || property.distanceFromCityCenter || "").toLowerCase().replace(",", ".");
  const num = parseFloat(s);
  if (!num || Number.isNaN(num)) return null;
  if (/min/.test(s)) return num; // already given in minutes
  const km = !s.includes("km") && /\d\s*m\b/.test(s) ? num / 1000 : num;
  return Math.max(1, Math.round(km * 12));
}

/** Bedrooms-to-bathrooms ratio; zero/missing bathrooms handled safely. */
export function bedBathRatio(property) {
  const beds = Number(property.bedrooms) || 0;
  const baths = Number(property.bathrooms) || 0;
  return baths > 0 ? beds / baths : 0;
}

// Infinity-safe sort (plain subtraction yields NaN for Infinity pairs).
const sortByValue = (arr, fn, ascending = true) =>
  [...arr].sort((a, b) => {
    const x = fn(a);
    const y = fn(b);
    if (x === y) return 0;
    if (ascending) return x < y ? -1 : 1;
    return x > y ? -1 : 1;
  });

/** Live / admin status → the 5 groups of the v30 Status filter. */
export const stageGroup = (stage) =>
  ({ high_demand: "available", booked: "sold" }[stage] || stage || "available");

export function filterProperties(properties, filters) {
  const f = { ...defaultFilters, ...filters };

  // Vendor name / exact property code → only those properties
  const byCode = f.keyword ? codeSearch(properties, f.keyword) : null;
  const codeIds = byCode ? new Set(byCode.map((p) => p.id)) : null;

  let result = properties.filter((p) => {
    // Hidden or archived properties never appear in public catalog views.
    if ((p.visibleAgents === false && !p._forceVisible) || p.archivedAt) return false;
    // Keyword — title, location, type, address
    if (codeIds) {
      if (!codeIds.has(p.id)) return false;
    } else if (f.keyword) {
      const specs = parseSmartQuery(f.keyword);
      if (!matchesSmartSpecs(p, specs)) return false;
      const haystack = `${p.title} ${p.location} ${p.address} ${p.propertyType} ${p.shortDescription} ${p.propertyCode || ""} ${p.vendorCode || ""} ${p.slug || ""} ${p.id || ""}`.toLowerCase();
      // every remaining word must match somewhere — "92 davos" finds street no. 92 in Davos
      if (!specs.words.every((w) => haystack.includes(w))) return false;
    }
    if (f.location) {
      // comma-separated list -> any match (multi-select)
      const locs = listOf(f.location);
      if (locs.length && !locs.some((l) => matchesLocation(p, l))) return false;
    }
    if (f.vendor) {
      const vendors = listOf(f.vendor).map((v) => v.toUpperCase());
      if (vendors.length && !vendors.includes(vendorOf(p))) return false;
    }
    if (f.propertyType) {
      // comma-separated list → any match (checkbox multi-select)
      const want = String(f.propertyType).split(",").map((t) => t.trim()).filter(Boolean);
      if (want.length && !want.includes(p.propertyType)) return false;
    }
    if (f.status && p.status !== f.status) return false;
    if (f.stage) {
      const want = listOf(f.stage);
      if (want.length && !want.includes(stageGroup(p.stage))) return false;
    }
    if (f.furnished && p.furnished !== f.furnished) return false;

    // Price range: only properties with a real price inside the range
    // ("price on request" has no number, so it drops out while filtering).
    if (f.minPrice || f.maxPrice) {
      const v = priceOf(p);
      if (!v) return false;
      if (f.minPrice && v < Number(f.minPrice)) return false;
      if (f.maxPrice && v > Number(f.maxPrice)) return false;
    }

    if (f.bedrooms && !matchCount(f.bedrooms, p.bedrooms)) return false;
    if (f.bathrooms && !matchCount(f.bathrooms, p.bathrooms)) return false;
    if (f.guests && !matchCount(f.guests, p.maxGuests)) return false;
    if (f.congressWalk) {
      const w = congressWalkMin(p);
      if (w == null || w > Number(f.congressWalk)) return false;
    }
    if (f.minSize && p.numericSize < Number(f.minSize)) return false;

    if (f.parking === "yes" && !hasParking(p.parking)) return false;
    if (f.parking === "no" && hasParking(p.parking)) return false;

    if (f.featuredOnly && !p.featured) return false;

    return true;
  });

  switch (f.sort) {
    case "price-asc":
      // "Price on request" (0 / missing) goes to the end, not the top.
      result = sortByValue(result, (p) => priceOf(p) || Infinity, true);
      break;
    case "price-desc":
      result = sortByValue(result, (p) => priceOf(p), false);
      break;
    case "congress-asc":
      result = sortByValue(result, (p) => landmarkKm(p, "congress"), true);
      break;
    case "promenade-asc":
      result = sortByValue(result, (p) => landmarkKm(p, "promenade"), true);
      break;
    case "ratio-desc":
      result = sortByValue(result, bedBathRatio, false);
      break;
    case "size-desc":
      result = sortByValue(result, (p) => p.numericSize ?? 0, false);
      break;
    case "distance-asc":
      result = sortByValue(result, (p) => p.numericDistance ?? Infinity, true);
      break;
    case "latest":
    default:
      // DB rows arrive already ordered by created_at desc (stable sort keeps
      // that); numeric sample ids still sort newest-first.
      result = [...result].sort(
        (a, b) => (Number(b.id) || 0) - (Number(a.id) || 0)
      );
      break;
  }

  return result;
}

/**
 * Build a list of active filter "chips" for display.
 * Returns [{ key, label }] where key matches a filter field to clear.
 */
export function getActiveFilterChips(filters) {
  const f = { ...defaultFilters, ...filters };
  const chips = [];
  if (f.keyword) chips.push({ key: "keyword", label: `“${f.keyword}”` });
  if (f.location) chips.push({ key: "location", label: listOf(f.location).join(", ") });
  if (f.vendor) chips.push({ key: "vendor", label: listOf(f.vendor).join(", ") });
  if (f.propertyType) chips.push({ key: "propertyType", label: f.propertyType });
  if (f.status) chips.push({ key: "status", label: f.status });
  if (f.furnished) chips.push({ key: "furnished", label: f.furnished });
  if (f.minPrice) chips.push({ key: "minPrice", label: `Min ${Number(f.minPrice).toLocaleString()}` });
  if (f.maxPrice) chips.push({ key: "maxPrice", label: `Max ${Number(f.maxPrice).toLocaleString()}` });
  if (f.bedrooms) chips.push({ key: "bedrooms", label: `${f.bedrooms} Beds` });
  if (f.bathrooms) chips.push({ key: "bathrooms", label: `${f.bathrooms} Washrooms` });
  if (f.guests) chips.push({ key: "guests", label: `${f.guests} Guests` });
  if (f.congressWalk) chips.push({ key: "congressWalk", label: `≤ ${f.congressWalk} min walk to Congress` });
  if (f.minSize) chips.push({ key: "minSize", label: `${f.minSize}+ m²` });
  if (f.parking === "yes") chips.push({ key: "parking", label: "Parking" });
  if (f.parking === "no") chips.push({ key: "parking", label: "No Parking" });
  if (f.featuredOnly) chips.push({ key: "featuredOnly", label: "Featured" });
  return chips;
}

export function countActiveFilters(filters) {
  return getActiveFilterChips(filters).length;
}
