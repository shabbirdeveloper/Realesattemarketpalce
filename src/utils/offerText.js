import { bathText, floorFact } from "./rooms.js";
import { chf, congressKm, walkMin, isStudio, n0, plural, priceParts, span, nightsOf, WEEK, WEEK_NIGHTS, VAT, longDay, addDays, today, townOf } from "./homes.js";
import { VALID_DAYS } from "../services/sentOffers.js";

/* The words of an offer and of a reminder, for WhatsApp or e-mail. The agent can change them before sending.
   Prices are for the WEF week and only written when showPrices is true. */

const hello = (who) => (who ? `Dear ${who},` : "Good day,");

export function offerText(list, { who = "", from = null, to = null, showPrices = true } = {}) {
  const own = from && to && !(from === WEEK.from && to === WEEK.to);
  const when = own ? `${span(from, to)} (${plural(nightsOf(from, to), "night")})` : `the WEF week, ${span(WEEK.from, WEEK.to)}`;
  const long = list.length <= 8;
  const line = (p, i) => {
    const q = showPrices ? priceParts(p) : null;
    const km = congressKm(p);
    const top = `*${i + 1}. ${p.title}*`;
    const facts = [townOf(p), isStudio(p) ? "studio" : n0(p.bedrooms) ? plural(n0(p.bedrooms), "bedroom") : "", bathText(p, { small: true }), floorFact(p)?.line || "", n0(p.maxGuests) ? `sleeps ${p.maxGuests}` : ""].filter(Boolean).join(" · ");
    if (!long) return `${top}\n${facts}${showPrices ? ` · ${q ? chf(q.total) : "price on request"}` : ""}`;
    return [top, facts, km != null ? `${walkMin(km)} min walk to the Congress Centre` : "",
      !showPrices ? "" : q ? `Rent ${chf(q.rent)}\nVAT ${VAT}% ${chf(q.vat)}\nRefundable deposit ${chf(q.dep)}\n*Total ${chf(q.total)}*` : "Price on request"].filter(Boolean).join("\n");
  };
  const note = [
    showPrices && !long ? `Prices include VAT ${VAT}% and the refundable deposit.` : "",
    showPrices && own ? `The prices are for the WEF week (${WEEK_NIGHTS} nights); the exact price for your dates is confirmed with your request.` : "",
    `The offer is valid until ${longDay(addDays(today(), VALID_DAYS))}, subject to availability.`,
  ].filter(Boolean).join(" ");
  return `${hello(who)}\n\nThank you for your request. ${list.length === 1 ? "This home suits" : "These homes suit"} your stay in Davos, ${when}:\n\n${list.map(line).join("\n\n")}\n\n${note}\n\n${list.length === 1 ? "May I reserve it for you?" : "Which one may I reserve for you?"}\n\nKind regards`;
}

/** o: the sent offer · list: its properties that are still free */
export function followText(o, list) {
  const when = o.from && o.until ? `, ${span(o.from, o.until)}` : "", n = list.length, gone = o.ids.length - n;
  if (!n) return `${hello(o.who)}\n\nI am writing about the offer for Davos${when}, which I sent you on ${longDay(o.at)}. ${o.ids.length === 1 ? "The home has" : "The homes have"} been taken in the meantime. I will gladly send you other homes for the same dates.\n\nMay I do that?\n\nKind regards`;
  return `${hello(o.who)}\n\nI hope you are well. May I follow up on the offer for Davos${when}, which I sent you on ${longDay(o.at)}?\n\n${list.map((p) => `• ${p.title}${n0(p.bedrooms) ? `, ${plural(n0(p.bedrooms), "bedroom")}` : ""}`).join("\n")}\n\n${gone > 0 ? `${n === 1 ? "This home is" : "These homes are"} still free; the ${gone === 1 ? "other has" : "others have"} been taken. ` : ""}The offer is valid until ${longDay(addDays(o.at, VALID_DAYS))}. ${n === 1 ? "Shall I reserve it for you" : "Which one may I reserve for you"}, or would you like to see other homes?\n\nKind regards`;
}

export const isEmail = (v) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(String(v || "").trim());
/** Full international number for wa.me · "" = choose the contact in WhatsApp · null = not usable */
export function waNumber(s) {
  const t = String(s || "").trim();
  if (!t) return "";
  const d = t.replace(/\D/g, "").replace(/^00/, "");
  return /^(\+|00)/.test(t) && /^[1-9]\d{7,14}$/.test(d) && !/[a-z]/i.test(t) ? d : null;
}
export const waLink = (n, text) => `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
export const gmailLink = (to, subject, text) =>
  `https://mail.google.com/mail/?view=cm&fs=1${isEmail(to) ? `&to=${encodeURIComponent(to.trim())}` : ""}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replace(/\*(.+?)\*/g, "$1"))}`;
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const t = document.createElement("textarea");
    t.value = text; t.style.cssText = "position:fixed;opacity:0"; document.body.append(t); t.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch { /* blocked */ }
    t.remove(); return ok;
  }
}
