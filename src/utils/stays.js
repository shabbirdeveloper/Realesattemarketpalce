/* Homes by town and size (design 40). Bedrooms are used because every listing has them. */
import { TOWNS, chf, congressKm, isHidden, isHotel, isStudio, n0, plural, rentOf, townOf } from "./homes.js";

export const SIZES = [["studio", "Studios"], ["1", "1 bedroom"], ["2", "2 bedrooms"], ["3", "3 bedrooms"], ["4", "4 bedrooms"], ["5", "5 bedrooms and more"], ["hotel", "Whole hotels"], ["ask", "Bedrooms on request"]];
export const sizeName = (k) => SIZES.find((s) => s[0] === k)?.[1] || "";
export const KINDS = [["", "All"], ["apartment", "Apartments"], ["chalet", "Chalets and houses"], ["studio", "Studios"], ["hotel", "Hotels and hotel rooms"]];
const OTHER = ["Commercial", "Office", "Event Space", "Restaurant", "Shop", "Spa", "Land"];
export const kindOf = (p) => (isHotel(p) ? "hotel" : isStudio(p) ? "studio" : /chalet|house|villa|residence|bungalow/i.test(p.propertyType || "") ? "chalet" : "apartment");
/** A hotel room counts by its bedrooms; only a property of the type "Hotel" is a whole hotel. */
export const sizeOf = (p) => (/^(whole )?hotel$/i.test(p.propertyType || "") ? "hotel" : isStudio(p) ? "studio" : !n0(p.bedrooms) ? "ask" : n0(p.bedrooms) >= 5 ? "5" : String(Math.max(1, Math.floor(n0(p.bedrooms)))));
export const slugOf = (t) => t.toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
export const stayHomes = (all) => all.filter((p) => !isHidden(p) && !OTHER.includes(p.propertyType));
export const townsIn = (list) => [...TOWNS, ...new Set(list.map(townOf).filter((t) => !TOWNS.includes(t)))];
export const freeNow = (p) => !p.stage || ["available", "high_demand"].includes(p.stage);
export const kindsIn = (list) => {
  const m = {}; list.forEach((p) => { const t = (p.propertyType || "home").toLowerCase(); m[t] = (m[t] || 0) + 1; });
  return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([t, n]) => plural(n, t)).join(", ");
};
export const fromText = (list, full) => { const r = full ? list.map(rentOf).filter(Boolean) : []; return r.length ? `from ${chf(Math.min(...r))}` : ""; };
export const groupsOf = (list) => SIZES.map(([k]) => [k, list.filter((p) => sizeOf(p) === k)]).filter((x) => x[1].length);
export const SORTS = [["best", "Featured"], ["low", "Price, low to high"], ["high", "Price, high to low"], ["near", "Nearest to the Congress Centre"], ["beds", "Most bedrooms"]];
const last = (x, y, d) => (x == null) - (y == null) || (x == null ? 0 : (x - y) * d);
const CMP = { low: (a, b) => last(rentOf(a), rentOf(b), 1), high: (a, b) => last(rentOf(a), rentOf(b), -1), near: (a, b) => last(congressKm(a), congressKm(b), 1), beds: (a, b) => last(n0(a.bedrooms) || null, n0(b.bedrooms) || null, -1) };
export const sortHomes = (list, k) => (CMP[k] ? [...list].sort(CMP[k]) : list);
