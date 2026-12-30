/* Floor, number of floors and en-suite bathrooms: one place for names, rules and texts.
   Used by the pages, the property table, the PDFs, the Excel list and the AI server (no React here).

   floorNumber       which floor a home is on: 0 = Ground Floor, 1 = First Floor, -1 = Basement
   numberOfFloors    how many floors a chalet, bungalow, villa or house has
   ensuiteBathrooms  how many of the bathrooms belong to a bedroom (part of the total)
   Empty (null) = not entered yet → nothing is shown. 0 en-suite bathrooms is a real answer. */

export const FLOOR_MIN = -5, FLOOR_MAX = 150, FLOORS_MAX = 60;
const ORD = ["Ground", "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth"];
const whole = (v) => (v === null || v === undefined || String(v).trim() === "" || !Number.isInteger(Number(v)) ? null : Number(v));
const nth = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"}`;

/** "floors": whole houses have a number of floors · "floor": homes inside a building are on a floor · "": land */
export function floorKind(type) {
  const t = String(type || "");
  if (/apartment|flat|studio|penthouse|room/i.test(t)) return "floor";
  if (/chalet|bungalow|villa|\bhouse\b/i.test(t)) return "floors";
  return /^land$/i.test(t.trim()) ? "" : "floor";
}
/** 2 → "Second Floor", 0 → "Ground Floor", -1 → "Basement", -2 → "Basement 2" */
export function floorName(v) {
  const n = whole(v); if (n === null) return "";
  return n < 0 ? (n === -1 ? "Basement" : `Basement ${-n}`) : `${ORD[n] || nth(n)} Floor`;
}
/** For reports: "Ground Floor", "Floor 2", "Basement" */
export const floorShort = (v) => { const n = whole(v); return n === null ? "" : n > 0 ? `Floor ${n}` : floorName(n); };
export const floorsName = (v) => { const n = whole(v); return n > 0 ? `${n} ${n === 1 ? "Floor" : "Floors"}` : ""; };

/** The one fact that fits the type: { key, label, value, report, line } · null when nothing is entered */
export function floorFact(p) {
  if (!p) return null; // still loading, or nothing entered
  const kind = floorKind(p?.propertyType);
  if (kind === "floor" && whole(p.floorNumber) !== null) return { key: "floorNumber", label: "Floor", value: floorName(p.floorNumber), report: floorShort(p.floorNumber), line: floorShort(p.floorNumber) };
  if (kind === "floors" && whole(p.numberOfFloors) > 0) return { key: "numberOfFloors", label: "Number of Floors", value: floorsName(p.numberOfFloors), report: String(whole(p.numberOfFloors)), line: `Number of Floors: ${whole(p.numberOfFloors)}` };
  return null;
}
export const ensuiteOf = (p) => { const n = whole(p?.ensuiteBathrooms); return n !== null && n >= 0 && Number(p.bathrooms) > 0 ? n : null; };
export const ensuiteText = (p) => { const n = ensuiteOf(p); return n === null ? "" : `En-suite: ${n}`; };
/** "4 Bathrooms (En-suite: 2)" */
export function bathText(p, { small = false } = {}) {
  const n = Number(p?.bathrooms) > 0 ? Number(p.bathrooms) : 0; if (!n) return "";
  const e = ensuiteText(p), w = n === 1 ? "Bathroom" : "Bathrooms";
  return `${n} ${small ? w.toLowerCase() : w}${e ? ` (${e})` : ""}`;
}

/** A row of the database (private links, small queries) → the names used here */
export const roomsOfRow = (row) => ({ propertyType: row.property_type, bathrooms: row.bathrooms, floorNumber: row.floor_number, numberOfFloors: row.number_of_floors, ensuiteBathrooms: row.ensuite_bathrooms });

/** Choices for the two fields: [value, text] */
export const FLOOR_OPTIONS = [["-2", "Basement 2"], ...Array.from({ length: 22 }, (_, i) => [String(i - 1), floorName(i - 1)])];
export const FLOORS_OPTIONS = Array.from({ length: 10 }, (_, i) => [String(i + 1), floorsName(i + 1)]);
/** adds the saved value when it is not in the usual list */
export const withValue = (options, v, name) => (v === "" || v == null || options.some(([k]) => k === String(v)) ? options : [...options, [String(v), name(v)]].sort((a, b) => a[0] - b[0]));

/* ---------- rules (the database checks the same, fix34) ---------- */
export const checkFloor = (s) => { const t = String(s ?? "").trim(); return t === "" || (/^-?\d+$/.test(t) && Number(t) >= FLOOR_MIN && Number(t) <= FLOOR_MAX) ? "" : `Floor must be a whole number from ${FLOOR_MIN} to ${FLOOR_MAX}.`; };
export const checkFloors = (s) => { const t = String(s ?? "").trim(); return t === "" || (/^\d+$/.test(t) && Number(t) >= 1 && Number(t) <= FLOORS_MAX) ? "" : `Number of Floors must be a whole number from 1 to ${FLOORS_MAX}.`; };
export function checkEnsuite(s, bathrooms) {
  const t = String(s ?? "").trim(); if (t === "") return "";
  if (!/^\d+$/.test(t)) return "En-suite bathrooms must be a whole number, 0 or more.";
  const total = Number(bathrooms) || 0;
  return Number(t) > total ? `En-suite bathrooms (${Number(t)}) cannot be more than all bathrooms (${total}).` : "";
}
/** Message of the database → words for the person */
export function roomError(message) {
  const m = String(message || "");
  if (/ensuite/i.test(m) && /check constraint/i.test(m)) return "En-suite bathrooms cannot be more than all bathrooms.";
  if (/floor_number/i.test(m) && /check constraint/i.test(m)) return checkFloor("x");
  if (/number_of_floors/i.test(m) && /check constraint/i.test(m)) return checkFloors("x");
  return "";
}
