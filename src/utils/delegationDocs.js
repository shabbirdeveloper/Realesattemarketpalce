/**
 * Delegation documents — data shape, defaults and all the arithmetic.
 * (Covering Letter · Proposal with Schedules A/B/C + flights + terms · Invoice and Contract)
 * Everything shown in the PDFs comes from one JSON object ("doc") stored per delegation.
 */
import { bathText, floorFact } from "./rooms.js";
import { priceOf } from "./filterProperties.js";
import { nearbyDistance, congressTravel } from "./nearby.js";

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
export const num = (v) => {
  const n = Number(String(v ?? "").replace(/[’',\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
/** 201425.98 → "201,425.98" */
export const money = (n) =>
  r2(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const pct = (n) => String(Number(n) || 0).replace(/\.0+$/, "");

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export const word = (n) => (n >= 0 && n <= 12 && Number.isInteger(n) ? WORDS[n] : String(n));
export const Word = (n) => { const w = word(n); return w.charAt(0).toUpperCase() + w.slice(1); };
export const plural = (n, one, many = one + "s") => (Number(n) === 1 ? one : many);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const parse = (iso) => { const [y, m, d] = String(iso || "").split("-").map(Number); return y && m && d ? { y, m, d } : null; };
/** "2026-12-11" → "11 December 2026" */
export const longDate = (iso) => { const p = parse(iso); return p ? `${p.d} ${MONTHS[p.m - 1]} ${p.y}` : ""; };
/** "2026-12-11" → "11.12.2026" */
export const dotDate = (iso) => { const p = parse(iso); return p ? `${String(p.d).padStart(2, "0")}.${String(p.m).padStart(2, "0")}.${p.y}` : ""; };
/** stay range: "16–22 January 2027" or "28 January – 3 February 2027" */
export function stayRange(from, to, short = false) {
  const a = parse(from), b = parse(to);
  if (!a || !b) return "";
  const mon = (m) => (short ? MONTHS[m - 1].slice(0, 3) : MONTHS[m - 1]);
  if (a.y === b.y && a.m === b.m) return `${a.d}–${b.d} ${mon(a.m)} ${a.y}`;
  return `${a.d} ${mon(a.m)} – ${b.d} ${mon(b.m)} ${b.y}`;
}
export function nights(from, to) {
  const a = Date.parse(from), b = Date.parse(to);
  return a && b && b > a ? Math.round((b - a) / 86400000) : 0;
}
const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const todayIso = () => new Date().toISOString().slice(0, 10);

/* ---------------- defaults ---------------- */
export function blankDoc() {
  const today = todayIso();
  return {
    brand: "WEF Davos 2027",
    event: "WEF Davos 2027 · Jan 2027",
    ref: `PR-${today.replace(/-/g, "")}-01`,
    to: "",
    issueDate: today,
    validDays: 4,
    stayFrom: "2027-01-16",
    stayTo: "2027-01-23",
    delegates: 0,
    roomsNote: "1 room each",

    accommodation: { kind: "properties", feePct: 3, vatPct: 3.8, letter: "", rows: [] },
    venue: { on: false, name: "", headline: "", note: "", amount: "", letter: "" },
    catering: { on: false, title: "Catering", guests: "", days: "", headline: "", vatPct: 8.1, note: "", letter: "", items: [] },
    chauffeur: { on: false, days: "", hours: 12, summary: "", driverRate: 300, mealRate: 50, vatPct: 8.1, letter: "", vehicles: [] },
    flights: { on: false, route: "", pax: "", currency: "INR", notes: "", letter: "", rows: [] },

    advancePct: 25,
    invoice: {
      date: today,
      pay1Pct: 25,
      deadline1: addDays(today, 2),
      deadline2: "2027-01-08",
      time: "6:00 p.m. (Swiss time)",
      issuer: "Success Partners (SP) GmbH",
      issuerLines: "Schaffhauserstrasse 550\n8052 Zürich, Switzerland\nVAT / MwSt CHE-113.485.305",
      iban: "",
      holder: "",
    },
  };
}

/** Start a new set from the delegation: client, dates, chosen properties and their prices. */
export function docFromDelegation(d, propsById = {}) {
  const doc = blankDoc();
  doc.to = d.client_name || d.name || "";
  if (d.arrival) doc.stayFrom = d.arrival;
  if (d.departure) doc.stayTo = d.departure;
  const items = (d.delegation_items || []).filter((i) => i.status !== "removed");
  const seen = new Set();
  for (const it of items) {
    if (seen.has(it.property_id)) continue;
    seen.add(it.property_id);
    const p = propsById[it.property_id] || {};
    const beds = Number(p.bedrooms) || 0;
    const baths = Number(p.bathrooms) || 0;
    const km = nearbyDistance(p.nearbyPlaces, "congress") || p.distanceFromCityCenter;
    const drive = congressTravel(km)?.drive?.replace(/[^\d]/g, "");
    doc.accommodation.rows.push({
      name: p.title || it.properties?.title || "Property",
      det: [
        beds ? `${beds} ${plural(beds, "bedroom")}` : "",
        bathText(p, { small: true }),
        floorFact(p)?.line || "",
      ].filter(Boolean).join(", ") + (drive ? ` · ${drive} min by car` : ""),
      beds,
      baths,
      chf: priceOf(p) || "",
    });
  }
  const beds = doc.accommodation.rows.reduce((s, r) => s + (Number(r.beds) || 0), 0);
  doc.delegates = Number(d.total_guests) || beds || 0;
  return doc;
}

/** Old saved sets keep working when new fields are added. */
export function withDefaults(saved) {
  const b = blankDoc();
  const s = saved || {};
  return {
    ...b, ...s,
    accommodation: { ...b.accommodation, ...(s.accommodation || {}) },
    venue: { ...b.venue, ...(s.venue || {}) },
    catering: { ...b.catering, ...(s.catering || {}) },
    chauffeur: { ...b.chauffeur, ...(s.chauffeur || {}) },
    flights: { ...b.flights, ...(s.flights || {}) },
    invoice: { ...b.invoice, ...(s.invoice || {}) },
  };
}

/* ---------------- arithmetic ---------------- */
export function compute(doc) {
  const acc = doc.accommodation;
  const accSub = r2(acc.rows.reduce((s, r) => s + num(r.chf), 0));
  const accFee = r2(accSub * num(acc.feePct) / 100);
  const accEx = r2(accSub + accFee);
  const accVat = r2(accEx * num(acc.vatPct) / 100);
  const accTotal = r2(accEx + accVat);
  const beds = acc.rows.reduce((s, r) => s + (Number(r.beds) || 0), 0);
  const baths = acc.rows.reduce((s, r) => s + (Number(r.baths) || 0), 0);

  const venue = doc.venue.on ? r2(num(doc.venue.amount)) : 0;

  const cat = doc.catering;
  const catEx = cat.on ? r2(cat.items.reduce((s, r) => s + num(r.chf), 0)) : 0;
  const catVat = r2(catEx * num(cat.vatPct) / 100);
  const catIncl = r2(catEx + catVat);

  const ch = doc.chauffeur;
  const days = num(ch.days);
  const drivers = ch.vehicles.length;
  const chService = ch.on ? r2(ch.vehicles.reduce((s, v) => s + num(v.perDay) * days, 0)) : 0;
  const chRooms = ch.on ? r2(drivers * days * num(ch.driverRate)) : 0;
  const chMeals = ch.on ? r2(drivers * days * num(ch.mealRate)) : 0;
  const chEx = r2(chService + chRooms + chMeals);
  const chVat = r2(chEx * num(ch.vatPct) / 100);
  const chIncl = r2(chEx + chVat);

  // Proposal: catering is quoted excl. VAT, its VAT is added below the subtotal
  const subtotal = r2(accTotal + venue + catEx + chIncl);
  const total = r2(subtotal + catVat);
  const advance = r2(accTotal * num(doc.advancePct) / 100);
  const pay1 = r2(total * num(doc.invoice.pay1Pct) / 100);
  const pay2 = r2(total - pay1);

  return {
    accSub, accFee, accEx, accVat, accTotal, beds, baths,
    venue, catEx, catVat, catIncl,
    days, drivers, chService, chRooms, chMeals, chEx, chVat, chIncl,
    subtotal, total, advance, pay1, pay2,
    nights: nights(doc.stayFrom, doc.stayTo),
  };
}

/** "accommodation, event location, catering, chauffeur service and flights" */
export function serviceList(doc, withFlights = true) {
  const s = ["accommodation"];
  if (doc.venue.on) s.push("event location");
  if (doc.catering.on) s.push("catering");
  if (doc.chauffeur.on) s.push("chauffeur service");
  if (withFlights && doc.flights.on) s.push("flights");
  return s.length > 1 ? `${s.slice(0, -1).join(", ")} and ${s[s.length - 1]}` : s[0];
}

/** Default sentences for the covering letter (the admin can overwrite each one). */
export function letterText(doc, c) {
  const n = doc.accommodation.rows.length;
  const kind = doc.accommodation.kind || "properties";
  return {
    accommodation:
      doc.accommodation.letter ||
      `${Word(n)} ${n === 1 ? kind.replace(/ies$/, "y").replace(/s$/, "") : kind} in Davos, ${c.beds} ${plural(c.beds, "bedroom")} with one bedroom for each delegate, close to the Congress Centre.`,
    venue: doc.venue.letter || `The ${doc.venue.name} venue${doc.venue.headline ? `: ${doc.venue.headline}` : ""}.`,
    catering: doc.catering.letter || `${doc.catering.title}${doc.catering.headline ? `: ${doc.catering.headline}` : ""}.`,
    chauffeur:
      doc.chauffeur.letter ||
      `${Word(c.drivers)} ${plural(c.drivers, "vehicle")} with ${plural(c.drivers, "chauffeur")} for ${word(c.days)} ${plural(c.days, "day")}.`,
    flights:
      doc.flights.letter ||
      `Indicative ${doc.flights.route || "flight"} fares for ${word(num(doc.flights.pax))} ${plural(num(doc.flights.pax), "passenger")}, quoted separately.`,
  };
}

export const FOOT =
  "Confidential · Mere receipt of this document constitutes acceptance of the NDA and NCA; no signature is required. Not to be shared without the author's consent. Circumvention: CHF 1,000 per day from detection, and from the time it reached a third party. If you received it without authority, do not forward it to anyone else, and destroy and delete it.";

/** General Terms and Conditions (from the reference proposal). {VALID} {ADV} are filled in. */
export const TERMS = [
  ["Scope", [
    "This proposal covers the services listed in it. These terms apply in principle to all products and services, whatever their kind. Points on accommodation apply only to accommodation.",
    "Accommodation is for accommodation only. Meetings, conferences and exhibitions are not allowed in it. The event location may be used only for the agreed purpose.",
    "Only the recipient or its delegation may use the accommodation and services. Subletting to third parties is not allowed.",
  ]],
  ["Price and payment", [
    "Amounts are in CHF unless stated. VAT is shown where stated.",
    "Flight fares are indicative and subject to availability, ticketing and exchange rates.",
    "Payment terms are given in the invoice. A payment counts only when received in the account of the Service Provider. The date of sending does not count.",
    "Interest of 20 % applies from the first missed due date.",
    "If a payment is delayed or unclear, the Service Provider may credit the amount paid to a future booking, or provide alternative accommodation. It need not be of the same category and is subject to availability. No compensation of any kind is given for delays, including delays beyond our control.",
    "If the recipient does not pay in full, the Service Provider and the vendor may, after written warning to the recipient, claim the unpaid amount directly from the end user or other third parties served. The recipient remains liable.",
    "Set-off by the recipient is not allowed unless agreed in writing. If any earlier invoices of the Service Provider or the vendor remain open, the Service Provider may offset them against advances or payments received under this contract, without notice.",
  ]],
  ["Acceptance, cancellation and changes", [
    "This proposal is valid for {VALID} days from issue. The accommodation is reserved only when an advance of {ADV} % of the accommodation price is received within this period. Payment of the invoice equals a fully signed contract, and a signature is then not required. Otherwise a signed copy is required by then, or the Service Provider may withdraw or renegotiate the terms.",
    "Cancellations, incomplete or partial payments and all commissions are 100 % non-refundable.",
    "Late arrival or early departure gives no right to a price reduction.",
    "Changes require written form. Vehicle availability and driver accommodation are subject to written booking confirmation.",
  ]],
  ["Handover, use and liability", [
    "Keys are handed over at the agreed check-in time, or as agreed for the property or service.",
    "Premises are handed over clean and with full inventory. Complaints must be reported within 24 hours of key handover. Otherwise the premises are deemed free of defects.",
    "The recipient keeps the premises clean and follows the house rules of the property, which are part of this agreement. It respects the neighbours and keeps the neighbours’ garage exit free.",
    "Pets are not allowed. If they are brought in, the recipient pays for new paint.",
    "The recipient is liable for all damage during the rental, including fire damage caused by negligence or breach of the rules.",
    "The recipient holds adequate liability insurance (bodily injury, death, property damage) and insurance for its own property. Proof on request. Policies shall waive subrogation against the lessor as far as legally permitted.",
  ]],
  ["Force majeure and the Annual Meeting 2027", [
    "Force majeure means any event beyond control, including natural events, strike, explosion, riot, war, terrorism, coup, epidemic, pandemic, lockdown, curfew, gathering restrictions or official decisions that affect the event, its holding or the participants’ attendance.",
    "If the Annual Meeting 2027 is postponed or cancelled for any reason, the agreement ends when the keys are returned. Amounts for unused days are refunded pro rata. The recipient owes no indemnification.",
    "Refunds are conditional on the Service Provider first being refunded by the owner or supplier. The Service Provider may deduct up to 25 % of the contract value for administration (Art. 119 Swiss Code of Obligations).",
    "If force majeure makes the premises uninhabitable, the property manager may cancel without compensation and refund the amount for unused days.",
  ]],
  ["Confidentiality and law", [
    "The content and existence of this proposal are confidential. No disclosure to third parties.",
    "This proposal is the entire agreement. Earlier statements have no effect. The recipient may not assign it without prior written approval of the Service Provider.",
    "Swiss law applies, in particular the Swiss Code of Obligations. The place of jurisdiction is the place of the premises.",
  ]],
];
