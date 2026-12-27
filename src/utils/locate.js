/*
 * Where is this property? Text → a point on the map.
 * 1. A street in the text is looked up in the official Swiss address register (swisstopo, free),
 *    which knows every house number.
 * 2. A named house or hotel is looked up in OpenStreetMap.
 * 3. "Davos" alone is NOT a point: a search for it returns a post box or a station, and the pin
 *    would stand on the wrong house. Then the answer is null.
 * Points are [lng, lat].
 */
import { km } from "./mapRoute.js";

const BOX = { w: 9.55, e: 10.05, s: 46.6, n: 46.95 }; // Davos / Prättigau / Albula
const inBox = (lng, lat) => lng > BOX.w && lng < BOX.e && lat > BOX.s && lat < BOX.n;
const TOWN = /\b(davos|klosters|alvaneu|wiesen|glaris|frauenkirch|wolfgang|laret|serneus|monbiel|platz|dorf|bad|region|switzerland|schweiz|suisse|graubünden|grisons|gr|ch|area|near|bei|center|centre|zentrum)\b/giu;

/** Nothing but a town, postcode or country? */
export const townOnly = (text) => !String(text || "").replace(TOWN, " ").replace(/\b\d{4}\b/g, " ").replace(/[^\p{L}\p{N}]+/gu, "");

const STREET = /((?:(?:obere|untere|hohe|alte|neue)\s+)?(?:[\p{L}'-]+(?:strasse|straße|str\.|str|weg|gasse|gässli|platz|allee|steig|halde)|promenade))(?![\p{L}])\s*(\d{1,3}(?:\.\d+)?\s?[a-z]?)?(?![\p{L}\p{N}])/iu;
/** "Baslerstrasse 2A, 7260 Davos Dorf" → { street: "Baslerstrasse", no: "2a" } */
export function streetOf(text) {
  const m = STREET.exec(String(text || ""));
  if (!m) return null;
  return { street: m[1].replace(/stra(ß)e$/i, "strasse").replace(/str\.?$/i, "strasse"), no: (m[2] || "").replace(/\s/g, "").toLowerCase() };
}
const townOfText = (t) => (/klosters/i.test(t) ? "Klosters" : /alvaneu/i.test(t) ? "Alvaneu" : "Davos");
const flat = (s) => s.toLowerCase().replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

async function register(text) {
  const s = streetOf(text);
  if (!s) return null;
  const town = townOfText(text), zip = /\b7[24]\d\d\b/.exec(text)?.[0] || "";
  const ask = async (q) => {
    const r = await fetch(`https://api3.geo.admin.ch/rest/services/api/SearchServer?type=locations&origins=address&sr=4326&limit=30&searchText=${encodeURIComponent(q)}`);
    if (!r.ok) return [];
    const want = s.street.toLowerCase();
    return ((await r.json()).results || []).map((x) => ({ at: [x.attrs.lon, x.attrs.lat], label: flat(x.attrs.label) }))
      .filter((x) => inBox(...x.at) && x.label.includes(town.toLowerCase()) && x.label.startsWith(`${want} `) && /^\d/.test(x.label.slice(want.length + 1)))
      .map((x) => ({ ...x, no: x.label.slice(want.length + 1).split(" ")[0] }));
  };
  let hits = await ask([s.street, s.no, zip, town].filter(Boolean).join(" "));
  const house = s.no && hits.find((x) => x.no === s.no);
  if (house) return { at: house.at, level: "house" };
  if (s.no && !hits.length) hits = await ask(`${s.street} ${town}`);
  if (!hits.length) return null;
  // no house number: the house closest to the middle of the street
  const mid = [0, 1].map((i) => hits.reduce((n, x) => n + x.at[i], 0) / hits.length);
  return { at: hits.reduce((a, b) => (km(b.at, mid) < km(a.at, mid) ? b : a)).at, level: "street" };
}

async function named(text) {
  const q = /switzerland|schweiz/i.test(text) ? text : `${text}, Switzerland`;
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ch&viewbox=${BOX.w},${BOX.n},${BOX.e},${BOX.s}&bounded=1&q=${encodeURIComponent(q)}`, { headers: { Accept: "application/json" } });
  if (!r.ok) return null;
  const x = (await r.json())?.[0];
  if (!x || ["boundary", "place", "landuse", "natural"].includes(x.class) || x.type === "post_box") return null;
  return { at: [+x.lon, +x.lat], level: x.class === "highway" ? "street" : "house" };
}

/** One text → { at, level: "house" | "street" } or null */
export async function lookup(text) {
  if (!text || townOnly(text)) return null;
  return (await register(text).catch(() => null)) || (await named(text).catch(() => null));
}
/** A property: its address first; when that names no house, the street in its name. */
export async function locate(address, title, location) {
  const a = await lookup(address);
  if (a?.level === "house") return a;
  const s = streetOf(title);
  const b = s ? await register(`${title}, ${/davos|klosters|alvaneu/i.test(title) ? "" : location || "Davos"}`).catch(() => null) : null;
  if (b && (!a || b.level === "house")) return b;
  if (a) return a;
  // a name of its own ("Casa Mele"), not a description ("Modern apartment")
  const own = title && !s && !/apartment|appartement|studio|bedroom|room|suite|flat|wohnung|luxury|modern|penthouse/i.test(title);
  return own ? lookup(`${title}, ${townOfText(`${title} ${location} ${address}`)}`) : null;
}

/* What the old search returned for a town name only: post boxes, stations, the middle of the town. */
const WRONG = [[9.82369, 46.7962], [9.84184, 46.80225], [9.82056, 46.79217], [9.82103, 46.79177], [9.84197, 46.80967], [9.85488, 46.8318],
  [9.79936, 46.76672], [9.7137, 46.70369], [9.87324, 46.84815], [9.77984, 46.74532], [9.89002, 46.86747], [9.87507, 46.88291], [9.64052, 46.67429]];
export const BY_HAND = "set by hand";
export const CHECKED = "swiss: "; // the exact house, from the address register
export const STREET_ONLY = "street: ";
export const NONE = "none: ";
/** Already checked (or set by hand)? Then the bulk check leaves it alone. */
export const isChecked = (query) => query === BY_HAND || [CHECKED, STREET_ONLY, NONE].some((x) => String(query || "").startsWith(x));
/** A saved point that only came from the town's name, so it is not the house. */
export const wrongPoint = (at, address) => townOnly(address) && WRONG.some((w) => km(w, at) < 0.03);
