/* Facts about a property the way the v35 screens show them.
   Nothing is guessed: what is not recorded comes back as null. */
import { nearbyDistance } from "../components/SpecGrid.jsx";
import { priceOf, stageGroup } from "./filterProperties.js";
import { ACTIVE_LOCATIONS, matchesLocation } from "../config/locations.js";

export const WEEK = { from: "2027-01-16", to: "2027-01-23" };
export const WEEK_NIGHTS = 7;
export const VAT = 3.8; // % on the rent
export const DEPOSIT = 10; // % refundable

export const NAT = new Intl.Collator("de", { numeric: true, sensitivity: "base" });
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many || (/y$/.test(one) ? one.replace(/y$/, "ies") : `${one}s`)}`;
export const chf = (n) => `CHF ${Math.round(n).toLocaleString("de-CH").replace(/[\u2019\u02bc]/g, "'")}`;

/** "1.5 km", "800 m", "1,2" → km; "12 min" or nothing → null */
export function kmFrom(raw) {
  const s = String(raw || "").toLowerCase().replace(",", ".").replace(/[≈~]/g, "").trim();
  const n = parseFloat(s);
  if (!n || Number.isNaN(n) || /\bmin/.test(s)) return null;
  return !s.includes("km") && /\d\s*m\b/.test(s) ? n / 1000 : n;
}
// same estimate as the property cards
export const walkMin = (km) => Math.max(1, Math.round(km * 12));
export const carMin = (km) => Math.max(1, Math.round(km * 2));
export const congressRaw = (p) => nearbyDistance(p.nearbyPlaces, "congress") || p.distanceFromCityCenter || "";
export const congressKm = (p) => kmFrom(congressRaw(p));

export const rentOf = (p) => { const n = priceOf(p); return n > 0 ? n : null; };
/** Rent for the WEF week with VAT, refundable deposit and their sum. */
export function priceParts(p) {
  const rent = rentOf(p);
  if (rent == null) return null;
  const vat = Math.round(rent * VAT) / 100;
  const dep = Math.round(rent * DEPOSIT) / 100;
  return { rent, vat: Math.round(vat), dep: Math.round(dep), total: Math.round(rent) + Math.round(vat) + Math.round(dep) };
}

export const n0 = (v) => (Number(v) > 0 ? Number(v) : 0);
const amen = (p) => (p.amenities || []).map((x) => String(x).toLowerCase());
/** true · false · null (not recorded) */
export const hasLift = (p) => { const a = amen(p); return a.some((x) => /elevator|^lift$|passenger lift/.test(x)) ? true : a.length ? false : null; };
export const hasParking = (p) => {
  if (p.parking) return !/^(no|none|keine?|nein|-|–|—)\b/i.test(String(p.parking).trim());
  const a = amen(p);
  return a.some((x) => /parking|garage/.test(x)) ? true : a.length ? false : null;
};
export const hasAmenity = (p, re) => { const a = amen(p); return a.length ? a.some((x) => re.test(x)) : null; };

const words = (p) => `${p.title} ${p.propertyType || ""} ${p.shortDescription || ""} ${(p.highlights || []).join(" ")} ${(p.amenities || []).join(" ")}`;
/** From the listing's own words, so only what the listing says itself. */
export const isLuxury = (p) => /luxur|high[- ]end|exclusive/i.test(words(p));
export const isModern = (p) => /\bmodern/i.test(words(p));
export const isHotel = (p) => /hotel/i.test(p.propertyType || "");
export const isStudio = (p) => /studio/i.test(p.propertyType || "") || (/studio/i.test(p.title || "") && !n0(p.bedrooms));
/** "studio" · "1" … "5" · "6" (six and more) · "" not recorded */
export const sizeKey = (p) => (isStudio(p) ? "studio" : n0(p.bedrooms) ? String(Math.min(6, Math.floor(n0(p.bedrooms)))) : "");
/** "3B2B" like the client's own list */
export const sizeCode = (p) => (isStudio(p) ? "Studio" : n0(p.bedrooms) ? `${n0(p.bedrooms)}B${n0(p.bathrooms) ? `${n0(p.bathrooms)}B` : ""}` : "");

/** The town of a property: the most exact place first, "Davos Region" only when nothing else fits. */
export function townOf(p) {
  return ACTIVE_LOCATIONS.slice(1).find((l) => matchesLocation(p, l)) || p.location || "Davos Region";
}
export const TOWNS = [...ACTIVE_LOCATIONS.slice(1)];

/** Can it still be offered? (Available, High demand or Offered) */
export const isFree = (p) => ["available", "offered"].includes(stageGroup(p.stage));
export const isHidden = (p) => (p.visibleAgents === false && !p._forceVisible) || !!p.archivedAt;

const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const parts = (iso) => { const [y, m, d] = String(iso).split("-").map(Number); return { y, m, d }; };
/** "16 – 23 Jan 2027" */
export function span(a, b) {
  const x = parts(a), y = parts(b);
  if (x.y !== y.y) return `${x.d} ${M[x.m - 1]} ${x.y} – ${y.d} ${M[y.m - 1]} ${y.y}`;
  return x.m === y.m ? `${x.d} – ${y.d} ${M[y.m - 1]} ${y.y}` : `${x.d} ${M[x.m - 1]} – ${y.d} ${M[y.m - 1]} ${y.y}`;
}
export const nightsOf = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 864e5);
export const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const longDay = (iso) => { const x = parts(iso); return new Date(Date.UTC(x.y, x.m - 1, x.d)).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); };
export const dayMon = (iso) => { const x = parts(iso); return `${x.d} ${M[x.m - 1]}`; };
