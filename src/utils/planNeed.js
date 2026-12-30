/*
 * Delegation planner (design 40): reads "20 people, 1 x 2-bedroom, 3 x 3-bedroom, 15 minutes walk"
 * and picks free homes for it. Fixed rules, no AI, nothing leaves the browser.
 */
import { ASKN, ASKWISH, askNum, askRead, askRent, capOf } from "./clientRequest.js";
import { WEEK, chf, congressKm, isFree, isHidden, isStudio, n0, plural, townOf, walkMin } from "./homes.js";

export const SIZE = { 0: "Studio", 1: "1-bedroom", 2: "2-bedroom", 3: "3-bedroom", 4: "4-bedroom", 5: "5 or more" };
export const EXAMPLES = ["20 people: 1 x 2-bedroom and 3 x 3-bedroom, max 15 minutes walk", "12 delegates, one bedroom each, close to the Congress Centre", "Two studios and one 4-bedroom"];
export const newNeed = () => ({ size: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, guests: 0, walk: 0, budget: 0, town: "", from: WEEK.from, to: WEEK.to, own: false, wish: [], country: "" });
export const needAny = (r) => !!r.guests || Object.values(r.size).some(Boolean);

/* "3 x 3-bedroom", "three three-bedroom apartments", "3 apartments with 3 bedrooms", "2 studios" */
export function needSizes(raw) {
  let t = ` ${raw.toLowerCase().replace(/[–—−‑]/g, "-").replace(/×/g, "x").replace(/\s+/g, " ")} `;
  const s = {}, W = ASKN, HOME = "(?:apartments?|flats?|homes?|houses?|chalets?|units?|properties|property|villas?|wohnungen|wohnung)", BR = "(?:-| )?(?:bed ?rooms?|bdrms?|brs?|beds?|schlafzimmer)\\b";
  const put = (b, n) => { if (n < 1 || n > 40 || b > 40) return; const k = Math.min(5, b); s[k] = (s[k] || 0) + n; };
  const eat = (re, f) => { t = t.replace(new RegExp(re, "g"), (...a) => { f(...a); return " ; "; }); };
  eat(`\\b(?:no|without|kein|keine)\\s+${W}${BR}(?:\\s+${HOME})?`, (_, b) => { s[Math.min(5, askNum(b))] = 0; }); eat("\\b(?:no|without) studios?\\b", () => { s[0] = 0; });
  eat(`\\b${W}\\s+${HOME}\\s+(?:with|of|mit|à)\\s+${W}${BR}(?: each)?`, (_, n, b) => put(askNum(b), askNum(n)));
  eat(`\\b${W}${BR}(?:\\s+${HOME})?\\s*(?:x|\\*|times)\\s*${W}\\b`, (_, b, n) => put(askNum(b), askNum(n)));
  eat(`\\b${W}\\s*(?:x|\\*|times|into|mal|pcs|of the|of)?\\s*${W}${BR}(?:\\s+${HOME})?`, (_, n, b) => put(askNum(b), askNum(n)));
  eat(`\\b${W}\\s*(?:x|\\*|times|into|mal)?\\s*studios?\\b`, (_, n) => put(0, askNum(n))); eat("\\b(?:a|the|one) studio\\b", () => put(0, 1));
  eat(`\\b(?:a|an|the)\\s+${W}${BR}`, (_, b) => put(askNum(b), 1)); eat(`\\b${W}(?:-| )?(?:bed ?rooms?|bdrms?|br|bed)\\s+${HOME}`, (_, b) => put(askNum(b), 1)); eat(`\\b${W}-bed ?rooms?\\b`, (_, b) => put(askNum(b), 1));
  return { s, rest: t };
}
/** Adds a message to the need → [new need, what was understood]. */
export function needRead(old, raw) {
  const { s, rest } = needSizes(raw), a = askRead(rest), low = raw.toLowerCase(), did = [], r = { ...old, size: { ...old.size } };
  if (/\b(start again|start over|new request|reset|clear)\b/.test(low)) return [newNeed(), ["reset"]];
  const has = Object.keys(s).length;
  if (has) { if (!/\b(also|add|plus|more|instead|change|make it|no |without)\b/.test(low)) r.size = newNeed().size; Object.assign(r.size, s); did.push("size"); }
  const g = a.guests || Number(/\bdelegation of (\d{1,3})\b/.exec(low)?.[1] || 0); if (g) { r.guests = g; did.push("guests"); }
  if (/(one|own|single|private|separate) (bed ?)?room (each|per|for each|for every)|(bed ?)?room each|single occupancy|own (bed ?)?rooms?/.test(low)) { r.own = true; did.push("own"); } else if (/shar(e|ed|ing)|two per (bed ?)?room|double occupancy/.test(low)) { r.own = false; did.push("own"); }
  const w = /\b(\d{1,2})\s*(?:-\s*(\d{1,2})\s*)?-?\s*min/.exec(low);
  if (a.walk || w) { r.walk = a.walk || Number(w[2] || w[1]); did.push("walk"); } if (/(any|no matter|doesn'?t matter)[^.]{0,20}(distance|walk)/.test(low)) { r.walk = 0; did.push("walk"); }
  if (a.from && a.to) { r.from = a.from; r.to = a.to; did.push("dates"); } if (a.town) { r.town = a.town; did.push("town"); } if (a.budget) { r.budget = a.budget; did.push("budget"); }
  if (a.country) r.country = a.country; if (a.wish.length) { r.wish = a.wish; did.push("wish"); }
  if (!has && !g && a.beds) { r.guests = r.guests || a.beds; r.own = true; did.push("guests"); }
  return [r, did];
}

const walkOf = (p) => { const km = congressKm(p); return km == null ? null : walkMin(km); };
const bedOf = (p) => (isStudio(p) && n0(p.bedrooms) <= 1 ? 0 : Math.floor(n0(p.bedrooms)));
/**
 * Free homes for the need: right size first, then a known walk within the limit, then the closest.
 * swap: { row: property id } chosen by hand · drop: ids taken out · used: already in the delegation · busy: taken on these dates
 */
export function needPlan(properties, r, { swap = {}, drop = [], used: have = [], busy = [] } = {}) {
  const used = new Set(have), gone = new Set([...drop, ...busy]), out = [], byId = new Map(properties.map((p) => [p.id, p]));
  const pool = properties.filter((p) => !isHidden(p) && isFree(p) && !/hotel$|office|commercial|event|restaurant|shop|spa|land/i.test(p.propertyType || "") && (n0(p.bedrooms) || isStudio(p)) && (!r.town || townOf(p) === r.town) && !used.has(p.id) && !gone.has(p.id));
  const near = pool.filter((p) => !r.walk || walkOf(p) == null || walkOf(p) <= r.walk);
  const cost = (p) => (!p.stage || p.stage === "available" ? 0 : 8) + (walkOf(p) == null ? (r.walk ? 40 : 14) : walkOf(p) / 3) + (askRent(p, r) == null ? 3 : 0) + r.wish.filter((w) => ASKWISH.find((x) => x[0] === w)[2](p) !== true).length * 6;
  const fits = (p, k) => (k === 5 ? bedOf(p) >= 5 : bedOf(p) === k);
  const best = (k, list) => list.filter((p) => !used.has(p.id) && fits(p, k)).sort((a, b) => (k === 5 ? (bedOf(a) - bedOf(b)) * 4 : 0) + cost(a) - cost(b))[0];
  const chosen = (key) => { const p = byId.get(swap[key]); return p && !used.has(p.id) && pool.includes(p) ? p : null; };
  const add = (k, i) => {
    const key = `${k}-${i}`; let p = chosen(key), note = "";
    if (!p) {
      p = best(k, near);
      if (!p && k < 5) for (const up of [k + 1, k + 2]) { p = best(Math.min(5, up), near.filter((x) => bedOf(x) <= k + 2)); if (p) { note = `No free ${SIZE[k].toLowerCase()}${r.walk ? ` within ${r.walk} min` : ""}, so one size larger`; break; } }
      if (!p) { p = best(k, pool); if (p) note = `Closest free ${SIZE[k].toLowerCase()}, but farther than ${r.walk} min`; }
    }
    if (p) used.add(p.id); out.push({ k, key, p: p || null, note });
  };
  const want = Object.entries(r.size).filter(([, n]) => n > 0).sort((a, b) => b[0] - a[0]);
  want.forEach(([k, n]) => { for (let i = 0; i < n; i++) add(Number(k), i); });
  const beds = () => out.reduce((s, x) => s + (x.p ? Math.max(1, bedOf(x.p)) : 0), 0), sleeps = () => out.reduce((s, x) => s + (x.p ? (r.own ? Math.max(1, bedOf(x.p)) : Math.max(capOf(x.p), bedOf(x.p) ? 1 : 2)) : 0), 0);
  // only the number of people is known: add homes until everyone has a place
  if (r.guests && !want.length) {
    for (let guard = 0; sleeps() < r.guests && guard < 40; guard++) {
      const left = r.own ? r.guests - beds() : Math.ceil((r.guests - sleeps()) / 2), k = Math.max(1, Math.min(5, left)); let p = null;
      for (const set of r.walk ? [near.filter((x) => walkOf(x) != null), near] : [near]) for (let q = k; q >= 1 && !p; q--) {
        const c = set.filter((x) => !used.has(x.id) && fits(x, q) && bedOf(x) <= Math.max(left, 1)).sort((a, b) => (q === 5 ? (bedOf(b) - bedOf(a)) * 3 : 0) + cost(a) - cost(b));
        if (c.length) p = chosen(`a-${out.length}`) || c[0];
      }
      if (!p) break;
      used.add(p.id); out.push({ k: Math.min(5, bedOf(p)), key: `a-${out.length}`, p, note: "", auto: true });
    }
  }
  const list = out.filter((x) => x.p).map((x) => x.p), rents = list.map((p) => askRent(p, r)), walks = list.map(walkOf).filter((x) => x != null), place = sleeps();
  return { rows: out, list, beds: beds(), sleeps: place, rent: rents.reduce((s, x) => s + (x || 0), 0), noPrice: rents.filter((x) => x == null).length, far: walks.length ? Math.max(...walks) : null, short: r.guests ? Math.max(0, r.guests - place) : 0, missing: out.filter((x) => !x.p) };
}
/** The answer of the planner in words. */
export function needSay(r, p, prices = true) {
  if (!p.list.length) return `I found no free home for this${r.walk ? ` within ${r.walk} minutes on foot` : ""}. Try a longer walk or other sizes.`;
  const asked = Object.entries(r.size).filter(([, n]) => n).map(([k, n]) => `${n} × ${SIZE[k].toLowerCase()}`).join(", ");
  return [`${asked ? `For ${asked}${r.guests ? ` and ${r.guests} people` : ""}` : `For ${r.guests} people${r.own ? ", one bedroom each," : ""}`} I propose ${plural(p.list.length, "home")} with ${plural(p.beds, "bedroom")}.`,
    p.short ? `${r.own ? "There are bedrooms" : "There is room"} for ${p.sleeps} of ${r.guests} people, so ${p.short} still ${p.short === 1 ? "needs" : "need"} a place.` : r.guests ? "Everyone has a place." : "",
    p.far != null ? `The farthest is ${p.far} minutes on foot from the Congress Centre.` : "", prices && p.rent ? `Rent ${chf(p.rent)} + VAT${p.noPrice ? `, ${plural(p.noPrice, "price")} on request` : ""}.` : "",
    prices && r.budget && p.rent ? (p.rent <= r.budget ? "That is within the budget." : `That is ${chf(p.rent - r.budget)} over the budget.`) : "", p.missing.length ? `${plural(p.missing.length, "home")} could not be found.` : ""].filter(Boolean).join(" ");
}
/** Other free homes, the closest match first. */
export function swapList(properties, old, taken, r, busy = []) {
  const skip = new Set([...taken, ...busy, old?.id]), need = old ? bedOf(old) : 0;
  return properties.filter((p) => !skip.has(p.id) && !isHidden(p) && isFree(p) && (n0(p.bedrooms) || isStudio(p)) && (!r?.walk || walkOf(p) == null || walkOf(p) <= r.walk))
    .sort((a, b) => Math.abs(bedOf(a) - need) - Math.abs(bedOf(b) - need) || (walkOf(a) ?? 99) - (walkOf(b) ?? 99));
}
export { bedOf, walkOf };
