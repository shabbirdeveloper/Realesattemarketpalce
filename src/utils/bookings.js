/*
 * One booking from the request to the paid invoices, in words (design 40).
 * No network and no React here, so it can be tested. The database decides every step;
 * this file only says what a step is called and what each side can do next.
 *
 *   req       sent, the landlord side (Rebook) answers
 *   ok        accepted, the client accepts or rejects the contract before the deadline
 *   conf      contract accepted: the property is reserved, the client signs
 *   signed    signed by the client, the landlord side signs next
 *   booked    signed by both, frozen, invoices issued
 *   released (withdrawn by the client) · declined · lwith (withdrawn by the landlord) · unavail · expired
 */
import { longDay, nightsOf, plural, span, walkMin, carMin } from "./homes.js";

export const VENDOR = {
  name: "Success Partners (SP) GmbH", also: "in cooperation with Penguin GmbH", street: "Schaffhauserstrasse 550", town: "8052 Zürich", land: "Switzerland",
  bank: "UBS", iban: "CH24 0021 5215 3103 0502 C", bic: "UBSWCHZH80A", vat: "CHE-113.485.305",
};
/** Used until the database has the contract (and for estimates on the property page). Same numbers as in fix35. */
export const FEES = { cleaning: 250, tax: 5.9, vat: 3.8, deposit: 10 };

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
/** CHF 1'234.50 (from francs) */
export const chf2 = (n) => `CHF ${chfN(n)}`;
export const chfN = (n) => Number(n || 0).toLocaleString("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[\u2019\u02bc]/g, "'");

/** Everything a client pays for a stay, in francs. */
export function stayAmounts({ rent, nights, guests, deposit }) {
  if (!(rent > 0) || !(nights > 0)) return null;
  const ppl = Math.max(1, guests || 1), vat = r2((rent * FEES.vat) / 100), tax = r2(FEES.tax * ppl * nights), dep = deposit == null ? r2((rent * FEES.deposit) / 100) : deposit;
  return { n: nights, ppl, rent, clean: FEES.cleaning, vat, vatRate: FEES.vat, tax, taxRate: FEES.tax, dep, inv: r2(rent + FEES.cleaning + vat + tax), all: r2(rent + FEES.cleaning + vat + tax + dep) };
}
/** The amounts of a booking: from its contract, else worked out from the offer or the list price (est). */
export function bookingAmounts(r) {
  const a = r.contract?.amounts;
  if (a) {
    const f = (k) => Number(a[k] || 0) / 100;
    return { n: a.nights, ppl: a.guests, rent: f("rent"), clean: f("cleaning"), vat: f("vat"), vatRate: Number(a.vat_rate), tax: f("tax"), taxRate: Number(a.tax_rate), dep: f("deposit"), inv: f("total"), all: r2(f("total") + f("deposit")) };
  }
  const n = nightsOf(r.check_in, r.check_out);
  if (r.price_minor) return stayAmounts({ rent: r.price_minor / 100, nights: n, guests: r.guests, deposit: (r.deposit_minor || 0) / 100 });
  const list = Number(r.properties?.numeric_price);
  const est = list > 0 ? stayAmounts({ rent: Math.round((list / 7) * n), nights: n, guests: r.guests }) : null;
  return est && { ...est, est: true };
}

const DAY2 = 2 * 864e5;
/** Where the booking stands. */
export function stateOf(r, now = Date.now()) {
  switch (r.status) {
    case "pending": case "awaiting_vendor": case "review": return "req";
    case "offered": return new Date(r.offer_expires_at).getTime() <= now ? "expired" : "ok";
    case "accepted": return { client_signed: "signed", final: "booked" }[r.contract?.state] || "conf";
    case "declined": return "declined";
    case "expired": return "expired";
    case "cancelled": return r.closed_by === "admin" ? "lwith" : "released";
    default: return "unavail";
  }
}
export const isOpen = (s) => ["req", "ok", "conf", "signed", "booked"].includes(s);
export const isHeld = (s) => ["conf", "signed", "booked"].includes(s);
export const isLate = (r, now = Date.now()) => stateOf(r, now) === "req" && (!!r.late_at || now - new Date(r.created_at).getTime() >= DAY2);
/** Is it this side's turn? */
export const isTodo = (r, side, now) => {
  const s = stateOf(r, now);
  return side === "l" ? s === "req" || s === "signed" : s === "ok" || s === "conf" || isLate(r, now);
};

/* t: words for the client, o: for the landlord side, n: the step that is running (0 = closed) */
export const STATES = {
  req: { t: "Waiting for the landlord", o: "New request", n: 2, tip: "The landlord accepts or rejects the request, usually within 2 days." },
  ok: { t: "Request accepted", o: "Waiting for the client", n: 3, tip: "The client accepts or rejects the contract before the deadline. After that it expires by itself." },
  conf: { t: "Contract to sign", o: "Client is signing", n: 4, tip: "The client signs first, then the landlord. Until the first signature either side can withdraw." },
  signed: { t: "Waiting for the landlord’s signature", o: "Your signature is needed", n: 4, tip: "The client has signed. A signed contract cannot be withdrawn." },
  booked: { t: "Booked", o: "Booked", n: 6, tip: "Signed by both sides. The contract is frozen and the invoices are issued." },
  released: { t: "Withdrawn", o: "Withdrawn by the client", n: 0, tip: "The request was withdrawn by the client." },
  declined: { t: "Contract rejected", o: "Contract rejected", n: 0, tip: "The client rejected the contract." },
  lwith: { t: "Withdrawn by the landlord", o: "Withdrawn by you", n: 0, tip: "The landlord withdrew before anyone signed." },
  unavail: { t: "Request rejected", o: "Rejected", n: 0, tip: "The landlord rejected the request, or the dates were taken." },
  expired: { t: "Expired", o: "Expired", n: 0, tip: "The contract was not accepted before the deadline." },
};
export const STEPS = { a: ["Request", "Landlord", "Your answer", "Signatures", "Booked"], l: ["Request", "Your answer", "Client", "Signatures", "Booked"] };

export const moment = (t) => new Date(t).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zurich" });
export const dayOf = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Zurich" });
/** "1 day 4 h left", "3 h 5 min left", "Time is up" */
export function leftText(ms) {
  const m = Math.ceil(ms / 6e4);
  if (m <= 0) return "Time is up";
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${plural(d, "day")} ${h} h left` : h ? `${h} h ${m % 60} min left` : `${m} min left`;
}

/** The sentence under the steps, as [before, bold, after]. */
export function sayOf(r, side, now = Date.now()) {
  const s = stateOf(r, now), by = r.offer_expires_at ? moment(r.offer_expires_at) : "", dep = bookingAmounts(r)?.dep, inv = dep === 0 ? "the invoice is issued." : "both invoices are issued.";
  if (side === "l") return ({
    req: r.status === "review" ? ["The owner has answered. Please check the answer, then accept or reject."] : ["Please accept or reject by ", moment(new Date(r.created_at).getTime() + DAY2), ". The dates stay open for other clients until a contract is accepted."],
    ok: ["You accepted. The client can accept the contract until ", by, ". Until then you can withdraw."],
    conf: ["The client accepted the contract and signs it next. You can withdraw until it is signed."], signed: ["The client signed the contract. Sign it to complete the booking."],
    booked: [`Signed by both sides. The contract is frozen and ${inv}`], released: ["The client withdrew the request."], declined: ["The client rejected the contract. The dates are free again."],
    lwith: ["You withdrew. The client was told."], unavail: ["This request was rejected, or the dates were taken."], expired: ["The client did not accept the contract in time. The dates are free again."],
  })[s];
  return ({
    req: isLate(r, now) ? ["The landlord has not answered for 2 days. You can withdraw the request, or keep waiting."]
      : r.status === "review" ? ["The owner has answered. Rebook checks the answer and writes to you."]
        : ["The landlord answers by ", moment(new Date(r.created_at).getTime() + DAY2), ". You get a notification in your inbox."],
    ok: ["", "Booking request accepted.", ` Accept the contract by ${by}, otherwise it expires by itself.`],
    conf: r.contract ? ["The property is reserved for you. The contract is ready: sign it and it goes back to the landlord."] : ["The property is reserved for you. Rebook prepares the contract."],
    signed: ["You signed. The contract is with the landlord for the second signature. It can no longer be withdrawn."], booked: [`Signed by both sides. The contract is frozen and ${inv}`],
    released: ["You withdrew this request."], declined: ["You rejected the contract. The dates are free again."], lwith: ["The landlord withdrew before the contract was signed."],
    unavail: ["The landlord rejected this request, or the property was booked by someone else."], expired: ["The contract was not accepted in time, so it expired and the dates are free again."],
  })[s];
}

export const invoicesOf = (r) => [...(r.invoices || [])].sort((a, b) => (a.kind === "INV" ? -1 : 1) - (b.kind === "INV" ? -1 : 1))
  .map((v) => ({ ...v, v: Number(v.amount_minor) / 100, paid: !!v.paid_at, t: v.kind === "INV" ? "Booking invoice" : "Security deposit invoice" }));

/** The four parts of a booking: [tab, anchor, name, where it stands, amount, on | now | ""]. */
export function partsOf(r, side, now) {
  const s = stateOf(r, now), me = side === "a", inv = invoicesOf(r), dep = bookingAmounts(r)?.dep;
  const pay = (k) => { const v = inv.find((x) => x.kind === k); return v ? [v.paid ? "Paid" : "Issued", v.v, "on"] : k === "DEP" && s === "booked" && dep === 0 ? ["No deposit", null, "on"] : ["After both signatures", null, ""]; };
  const book = { req: [me ? "Waiting for the landlord" : "Your answer is needed", "now"], ok: ["Request accepted", "on"], booked: ["Booked", "on"] }[s] || [me ? "Reserved for you" : "Reserved", "on"];
  const ctr = { req: ["After the request is accepted", ""], ok: [me ? "Accept or reject it" : "With the client", "now"], conf: [me ? "Issued, sign it" : "Issued, client signs", "now"], signed: [me ? "Signed by you" : "Sign it", "now"], booked: ["Signed and frozen", "on"] }[s] || ["", ""];
  return [["", "bkTop", "Property booking", book[0], null, book[1]], ["contract", "bkCtr", "Property contract", ctr[0], null, ctr[1]], ["", "bkInv", "Property invoice", ...pay("INV")], ["", "bkDep", "Property deposit", ...pay("DEP")]];
}
/** The issued but unpaid invoice behind a part ("bkInv", "bkDep"), or undefined. */
export const owedFor = (r, anchor) => invoicesOf(r).find((v) => !v.paid && anchor === (v.kind === "INV" ? "bkInv" : "bkDep"));
/** The line under each of the three page tabs, long for wide screens and short for phones: { info, booking, contract } = [long, short]. */
export function tabsOf(r, side, now, { rooms = "", photos = 0 } = {}) {
  const s = stateOf(r, now), own = side === "l", owe = invoicesOf(r).filter((v) => !v.paid).length, pics = photos ? plural(photos, "photo") : "";
  const booking = !isOpen(s) ? ["Closed", "Closed"] : s === "req" ? (own ? ["Your answer is needed", "To answer"] : ["Waiting for the landlord", "Waiting"]) : s === "ok" ? ["Request accepted", "Accepted"] : s !== "booked" ? ["Dates reserved", "Reserved"]
    : owe ? (own ? [`${plural(owe, "invoice")} not paid yet`, `${owe} not paid`] : [`${plural(owe, "invoice")} to pay`, `${owe} to pay`]) : ["Everything is paid", "All paid"];
  const contract = !isOpen(s) ? ["No open contract", "Closed"] : {
    req: [own ? "After you accept" : "After the landlord accepts", "Later"], ok: own ? ["With the client", "With client"] : ["Ready to accept", "To accept"],
    conf: !r.contract ? ["Being prepared", "Later"] : own ? ["The client signs next", "With client"] : ["Ready to sign", "To sign"],
    signed: own ? ["Your signature is needed", "To sign"] : ["Signed by you, 1 of 2", "1 of 2 signed"], booked: ["Signed by both sides", "Signed"],
  }[s];
  return { info: [[rooms, pics].filter(Boolean).join(" · ") || "Rooms, map and price", pics || "Details"], booking, contract };
}
/** Contract issued · signed 1 of 2 · invoices issued: [text, done, tab, anchor] */
export function docsOf(r, now) {
  const s = stateOf(r, now), n = (r.contract?.client_signed_at ? 1 : 0) + (r.contract?.final_at ? 1 : 0);
  return [["Contract issued", isHeld(s) && !!r.contract, "contract", "bkCtr"], [n === 1 ? "Signed 1 of 2" : "Contract signed", n === 2, "contract", "bkCtr"], [bookingAmounts(r)?.dep === 0 ? "Invoice issued" : "2 invoices issued", s === "booked", "", "bkInv"]];
}
/** The rows of the contract and of the booking invoice: [name, note, amount] */
export const amountRows = (a) => [
  ["Rent", plural(a.n, "night"), a.rent],
  a.clean ? ["Cleaning", "Once per stay", a.clean] : 0,
  a.vat ? [`VAT ${a.vatRate}%`, "On the rent", a.vat] : 0,
  a.tax ? ["Guest tax", `CHF ${a.taxRate.toFixed(2)} × ${plural(a.ppl, "guest")} × ${plural(a.n, "night")}`, a.tax] : 0,
].filter(Boolean);

export const numberOf = (r, k) => (k === "C" && r.contract?.number) || `${k}${String(r.reference || "").slice(2)}`;
export const stayOf = (r) => `${span(r.check_in, r.check_out)}`;
export const longStay = (r) => `${longDay(r.check_in)} to ${longDay(r.check_out)}`;
export const guestsText = (r) => (r.guests ? plural(r.guests, "guest") : "Guests to confirm");
/** Six dates of the contract: [text, time or null] */
export function contractDates(r, side) {
  const c = r.contract || {}, own = side === "l";
  return [[own ? "Contract sent to the client" : "Contract sent to you", r.offered_at], [own ? "Accepted by the client" : "Accepted by you", c.issued_at], [own ? "Signed by the client" : "Signed by you", c.client_signed_at],
    [own ? "Sent to you for signature" : "Sent to the landlord for signature", c.client_signed_at], [own ? "Signed by you" : "Signed by the landlord", c.final_at], [own ? "Signed contract sent to the client" : "Signed contract sent to you", c.final_at]];
}
export const EVENTS = {
  pending: "Request sent", awaiting_vendor: "The owner was asked", review: "The owner has answered", offered: "Request accepted by the landlord", unavailable: "Request rejected", accepted: "Contract accepted and issued",
  late: "No answer from the landlord for 2 days", signed: "Contract signed by the client", booked: "Contract signed by the landlord and frozen", invoices: "Invoices issued", declined: "Contract rejected by the client", expired: "Expired: contract not accepted in time",
};

/* ---------- facts about a property; what is not recorded is "On request", never a guess ---------- */
export const roomsText = (beds, baths) => (!(beds > 0) && !(baths > 0) ? "Bedrooms and bathrooms to confirm"
  : `${beds > 0 ? plural(beds, "bedroom") : "Bedrooms to confirm"} · ${baths > 0 ? plural(baths, "bathroom") : "Bathrooms to confirm"}`);
/** "11 bedrooms · 8 bathrooms + 1 home to confirm" */
export function roomsSum(list) {
  const one = (k, t) => { const ok = list.filter((p) => Number(p[k]) > 0), open = list.length - ok.length; return !ok.length ? `${t}s to confirm` : plural(ok.reduce((s, p) => s + Number(p[k]), 0), t.toLowerCase()) + (open ? ` + ${plural(open, "home")} to confirm` : ""); };
  return `${one("bedrooms", "Bedroom")} · ${one("bathrooms", "Bathroom")}`;
}
export const wayTo = (km) => (km == null ? null : { km, walk: walkMin(km), car: carMin(km) });
