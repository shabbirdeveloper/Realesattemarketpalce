/* Booking requests: names, colours, countdown and error texts (no network here, so it can be tested). */

export const REQUEST_STATUS = {
  pending: ["Submitted", "wait"], awaiting_vendor: ["Waiting for the owner", "wait"], review: ["Being checked", "wait"],
  offered: ["Offer open", "offer"], accepted: ["Reserved", "ok"], declined: ["Rejected", "off"], expired: ["Expired", "off"],
  unavailable: ["Not available", "bad"], cancelled: ["Cancelled", "off"],
};
export const TONE = {
  wait: "bg-[#f3efe4] text-[#6b5a2e]", offer: "bg-gold text-charcoal", ok: "bg-emerald-50 text-emerald-700", bad: "bg-red-50 text-red-600", off: "bg-cloud text-charcoal/55",
};
export const OPEN = ["pending", "awaiting_vendor", "review", "offered"];

/** ms → "6 days 4 h", "3 h 05 min", "4 min 09 s", or "" when it is over */
export function timeLeft(ms) {
  if (!(ms > 0)) return "";
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60, two = (n) => String(n).padStart(2, "0");
  if (d >= 1) return `${d} day${d === 1 ? "" : "s"} ${h} h`;
  if (h >= 1) return `${h} h ${two(m)} min`;
  return `${m} min ${two(s % 60)} s`;
}
/** 48 → "48 hours", 168 → "7 days" */
export const hoursText = (h) => (h > 48 && h % 24 === 0 ? `${h / 24} days` : `${h} hour${h === 1 ? "" : "s"}`);
export const PRESETS = [24, 48, 168, 240, 480];

const nights = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
/** Our list price (7 nights of the WEF week) for these nights, in CHF, like the database does it. */
export const listPrice = (weekly, a, b) => (Number(weekly) > 0 ? Math.round((Number(weekly) / 7) * nights(a, b)) : null);

const TEXT = {
  NOT_ALLOWED: "You are not allowed to do this.", NOT_FOUND: "This property is no longer offered.", BAD_DATES: "Please check the dates. They must be in the future.",
  NOT_APPROVED: "Your proposal has to be approved first.", DUPLICATE: "You already have an open request for this property on these dates.", TAKEN: "These dates have just been taken.",
  RATE_LIMITED: "Too many requests in the last hour. Please try again later.", NOT_OPEN: "This is no longer open. Please reload the page.", ASK_ADMIN: "The dates are already reserved. Please contact Rebook to cancel.",
  SIGNED: "The contract is signed. It can no longer be withdrawn or changed.", BAD_NAME: "Please check the name.", BAD_EMAIL: "Please check the email address.", BAD_IMAGE: "This picture could not be used. Please choose a JPG or PNG.", CHANGED: "The contract has changed after the first signature. Please contact Rebook.",
  BAD_PRICE: "Please check the price.", BAD_VALUE: "Please check the values.", BAD_STATUS: "The status has changed in the meantime. Please reload.",
};
export const requestError = (e) => {
  const m = String(e?.message || e || ""), k = Object.keys(TEXT).find((x) => new RegExp(`\\b${x}\\b`).test(m));
  return k ? TEXT[k] : "Something went wrong. Please try again.";
};
/** The tables of fix31 are not in the database yet. */
export const notSetUp = (e) => ["42P01", "PGRST202", "PGRST205", "42883"].includes(e?.code);
