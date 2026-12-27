/* Rules for editing a property in place: what each field looks like as text, how it is checked and saved. Pure functions (tested). */
import { priceOf } from "../../utils/filterProperties.js";
import { nearbyDistance } from "../../utils/nearby.js";
import { checkEnsuite, checkFloor, checkFloors } from "../../utils/rooms.js";

const text = (max, { required = false, label = "This field" } = {}) => ({
  from: (v) => String(v ?? ""),
  to: (s) => s.trim() || (required ? "" : null),
  check: (s) => (required && !s.trim() ? `${label} cannot be empty.` : s.length > max ? `${label}: at most ${max} characters.` : ""),
});
const whole = (label, min, max, empty = null) => ({
  from: (v) => (v == null || v === "" ? "" : String(v)),
  to: (s) => (s.trim() === "" ? empty : Number(s)),
  check: (s) => (s.trim() === "" || (/^-?\d+$/.test(s.trim()) && Number(s) >= min && Number(s) <= max) ? "" : `${label} must be a whole number from ${min} to ${max}.`),
});
const list = (label, each = 80) => ({
  from: (v) => (v || []).join("\n"),
  to: (s) => [...new Set(s.split(/\n|,/).map((x) => x.trim()).filter(Boolean))],
  check: (s) => (s.split(/\n|,/).some((x) => x.trim().length > each) ? `${label}: at most ${each} characters per line.` : ""),
});

export const FIELDS = {
  title: text(150, { required: true, label: "The name" }),
  address: text(250, { label: "Address" }),
  location: text(80, { required: true, label: "Location" }),
  propertyType: text(60, { required: true, label: "Type" }),
  vendorCode: text(20, { label: "Vendor code" }),
  price: {
    ...text(80, { label: "Price" }),
    to: (s) => (/^\s*\d[\d'’., ]*$/.test(s) ? `CHF ${Number(s.replace(/[^\d]/g, "")).toLocaleString("de-CH").replace(/[\u2019\u02bc]/g, "'")}` : s.trim() || "Price on request"),
  },
  bedrooms: whole("Bedrooms", 0, 200, 0),
  bathrooms: whole("Bathrooms", 0, 200, 0),
  maxGuests: whole("Guests", 1, 2000),
  size: text(40, { label: "Size" }),
  furnished: text(40, { label: "Furnishing" }),
  parking: text(80, { label: "Parking" }),
  floorNumber: { ...whole("Floor", -5, 150), check: checkFloor },
  numberOfFloors: { ...whole("Number of Floors", 1, 60), check: checkFloors },
  ensuiteBathrooms: { ...whole("En-suite bathrooms", 0, 200), check: () => "" }, // checked against all bathrooms below
  heating: text(80, { label: "Heating" }),
  yearBuilt: whole("Year built", 1200, 2100),
  shortDescription: text(1200, { label: "Short text" }),
  fullDescription: text(20000, { label: "Description" }),
  highlights: list("Highlights"),
  amenities: list("Amenities"),
};
/* distances live in their own table */
export const PLACES = { congress: "Congress Centre", promenade: "Promenade" };
const placeCheck = (s) => (!s.trim() || /^[≈~]?\s*\d+([.,]\d+)?\s*(km|m|min)$/i.test(s.trim()) ? "" : "Distance: please write it like 1.2 km or 800 m.");

export function draftOf(p) {
  const d = {};
  for (const [k, f] of Object.entries(FIELDS)) d[k] = f.from(p[k]);
  for (const k of Object.keys(PLACES)) d[`km_${k}`] = nearbyDistance(p.nearbyPlaces, k) || "";
  return d;
}
/** What differs from the saved property: { changes (UI names), places, errors, count } */
export function diffOf(p, draft) {
  const was = draftOf(p), changes = {}, places = {}, errors = {};
  for (const [k, f] of Object.entries(FIELDS)) {
    if (draft[k] === was[k]) continue;
    const e = f.check(draft[k]);
    if (e) errors[k] = e; else changes[k] = f.to(draft[k]);
  }
  // en-suite is part of all bathrooms: checked when one of the two is changed
  if (draft.ensuiteBathrooms !== was.ensuiteBathrooms || draft.bathrooms !== was.bathrooms) {
    const e = checkEnsuite(draft.ensuiteBathrooms, draft.bathrooms);
    if (e) { errors.ensuiteBathrooms = e; delete changes.ensuiteBathrooms; }
  }
  if ("price" in changes) changes.numericPrice = priceOf({ price: changes.price });
  if ("size" in changes) changes.numericSize = Number((String(changes.size || "").match(/\d+([.,]\d+)?/) || ["0"])[0].replace(",", ".")) || 0;
  for (const k of Object.keys(PLACES)) {
    const v = draft[`km_${k}`];
    if (v === was[`km_${k}`]) continue;
    const e = placeCheck(v);
    if (e) errors[`km_${k}`] = e; else places[k] = v.trim();
  }
  const count = Object.keys(draft).filter((k) => draft[k] !== was[k]).length;
  return { changes, places, errors, count };
}
/** The property as it looks after saving. */
export function applyPlaces(p, places) {
  let near = [...(p.nearbyPlaces || [])];
  for (const [k, distance] of Object.entries(places)) {
    const i = near.findIndex((n) => `${n.type || ""} ${n.name || ""}`.toLowerCase().includes(k));
    if (i >= 0) near = distance ? near.map((n, j) => (j === i ? { ...n, distance } : n)) : near.filter((_, j) => j !== i);
    else if (distance) near.push({ type: "Landmark", name: k === "congress" ? "Congress Centre" : "Promenade 63", distance });
  }
  return near;
}
