/* Smart Finder: which homes together fit a delegation. Pure functions, no AI, no network (tested in tests/planner).
   Rooms: every VIP and every executive gets an own bedroom; other delegates share, two in a bedroom. */
import { askCheck } from "./clientRequest.js";
import { congressKm, isFree, isHidden, isLuxury, isStudio, n0, nightsOf, priceParts, rentOf, WEEK, WEEK_NIGHTS } from "./homes.js";

export const EMPTY = { delegates: null, homes: null, vip: null, exec: null, from: null, to: null, budget: null, town: null, walk: 0, wish: [], who: "", mail: "", tel: "", country: "", other: [], notes: [] };
const NOT_HOMES = /commercial|office|event space|restaurant|shop|spa|land/i;

export const others = (a) => Math.max(0, (a.delegates || 0) - (a.vip || 0) - (a.exec || 0));
export const bedroomsNeeded = (a) => (a.vip || 0) + (a.exec || 0) + Math.ceil(others(a) / 2);
export const bedsOf = (p) => (isStudio(p) ? 1 : Math.floor(n0(p.bedrooms)));
export const sleeps = (p) => n0(p.maxGuests) || bedsOf(p) * 2;

/** "" or what is wrong with an answer */
export function checkAnswer(key, v, a) {
  const n = Number(v);
  const whole = Number.isInteger(n) && n >= 0;
  if (key === "delegates") return whole && n >= 1 && n <= 500 ? "" : "Please enter a number from 1 to 500.";
  if (key === "homes") return !whole || n > 60 ? "Please enter a number from 1 to 60." : n > a.delegates ? `That is more apartments than delegates (${a.delegates}).` : "";
  if (key === "vip") return !whole ? "Please enter a number." : n > a.delegates ? `There are only ${a.delegates} delegates.` : "";
  if (key === "exec") return !whole ? "Please enter a number." : n > a.delegates - (a.vip || 0) ? `Only ${a.delegates - (a.vip || 0)} delegates are left after the VIPs.` : "";
  if (key === "budget") return whole && n <= 1e8 ? "" : "Please enter the budget in CHF as a number.";
  return "";
}
export function checkDates(from, to, today) {
  if (!from || !to) return "Please choose both dates.";
  if (from < today) return "Check-in is in the past.";
  if (to <= from) return "Check-out must be after check-in.";
  return nightsOf(from, to) > 90 ? "At most 90 nights." : "";
}

const nightsFactor = (a) => (a.from && a.to ? nightsOf(a.from, a.to) : WEEK_NIGHTS) / WEEK_NIGHTS;
/** Is the price an estimate? (the list price is for the WEF week) */
export const isEstimate = (a) => !!a.from && (a.from !== WEEK.from || a.to !== WEEK.to);

/**
 * The cheapest set (by `cost`) of exactly n homes with at least `need` bedrooms: exact, by dynamic programming.
 * items: [{ beds, cost }] → indexes, or null
 */
export function pickExact(items, n, need) {
  const INF = Infinity, W = need + 1;
  let best = Array.from({ length: n + 1 }, () => new Float64Array(W).fill(INF));
  best[0][0] = 0;
  const took = items.map(() => new Uint8Array((n + 1) * W));
  const from = items.map(() => new Int16Array((n + 1) * W));
  items.forEach((it, i) => {
    for (let k = Math.min(n, i + 1); k >= 1; k--) {
      for (let b = need; b >= 0; b--) {
        if (best[k - 1][b] === INF) continue;
        const nb = Math.min(need, b + it.beds), c = best[k - 1][b] + it.cost;
        if (c < best[k][nb]) { best[k][nb] = c; took[i][k * W + nb] = 1; from[i][k * W + nb] = b; }
      }
    }
  });
  if (best[n][need] === INF) return null;
  const out = [];
  for (let i = items.length - 1, k = n, b = need; i >= 0 && k > 0; i--) {
    if (took[i][k * W + b]) { out.push(i); b = from[i][k * W + b]; k--; }
  }
  return out.length === n ? out.reverse() : null;
}

/** Who sleeps where: VIPs in the best homes first, then executives, then the others (two per bedroom). */
function allocate(homes, a) {
  let vip = a.vip || 0, exec = a.exec || 0, rest = others(a);
  const rank = [...homes].sort((x, y) => Number(isLuxury(y.p)) - Number(isLuxury(x.p)) || (rentOf(y.p) || 0) - (rentOf(x.p) || 0));
  rank.forEach((h) => {
    let rooms = bedsOf(h.p), space = sleeps(h.p);
    const v = Math.min(vip, rooms, space); vip -= v; rooms -= v; space -= v;
    const e = Math.min(exec, rooms, space); exec -= e; rooms -= e; space -= e;
    const o = Math.min(rest, rooms * 2, space); rest -= o;
    h.people = { vip: v, exec: e, other: o };
  });
  // no home stays empty while another one is full
  for (const h of homes.filter((x) => x.people.vip + x.people.exec + x.people.other === 0)) {
    const k = ["other", "exec", "vip"].find((t) => homes.some((x) => x.people[t] > 0 && x.people.vip + x.people.exec + x.people.other > 1));
    if (!k) break;
    const giver = homes.filter((x) => x.people[k] > 0 && x.people.vip + x.people.exec + x.people.other > 1).sort((x, y) => y.people[k] - x.people[k])[0];
    const n = k === "other" ? Math.min(giver.people.other, bedsOf(h.p) * 2, sleeps(h.p), Math.max(1, Math.ceil(giver.people.other / 2))) : 1;
    giver.people[k] -= n; h.people[k] += n;
  }
  return vip + exec + rest === 0;
}

/**
 * busy: Set of property ids that the calendar says are taken on these dates (optional)
 * → { plans: [{ key, title, homes: [{ p, people, check }], rent, priced, total, sleeps, beds, over }], need, free, reason }
 */
export function makePlans(properties, a, { busy = null, showPrices = true } = {}) {
  const need = bedroomsNeeded(a);
  const f = nightsFactor(a);
  const req = { guests: 0, beds: 0, baths: 0, budget: 0, town: a.town || "", walk: a.walk || 0, wish: a.wish || [], from: a.from, to: a.to };
  let pool = properties.filter((p) => !isHidden(p) && isFree(p) && bedsOf(p) > 0 && !NOT_HOMES.test(p.propertyType || "") && !(busy && busy.has(p.id)))
    .map((p) => ({ p, check: askCheck(p, req, false) }));
  const free = pool.length;
  if (a.town) { const there = pool.filter((x) => !x.check.miss.some((m) => m.w === 3)); if (there.reduce((s, x) => s + bedsOf(x.p), 0) >= need) pool = there; }
  if (!pool.length) return { plans: [], need, free, reason: "No home is free for these answers." };

  const COST = {
    match: (x) => 1 + x.check.score * 2 + (rentOf(x.p) == null ? 0.6 : 0) + Math.min(3, congressKm(x.p) ?? 2) * 0.25,
    price: (x) => (rentOf(x.p) == null ? null : (rentOf(x.p) * f) / 1000 + x.check.score * 0.5),
    near: (x) => (congressKm(x.p) == null ? null : 0.2 + congressKm(x.p) * 2 + x.check.score * 0.2),
  };
  const solve = (key) => {
    const items = pool.map((x) => ({ ...x, beds: bedsOf(x.p), base: COST[key](x) })).filter((x) => x.base != null)
      .map((x) => ({ ...x, cost: x.base + Math.max(0, x.beds - need) * 0.4 + x.beds * 0.001 }))
      .sort((x, y) => x.cost / Math.min(x.beds, need) - y.cost / Math.min(y.beds, need));
    // enough choice for an exact answer without slowing the phone down: the best per size
    const seen = {}, short = items.filter((x) => (seen[x.beds] = (seen[x.beds] || 0) + 1) <= 45);
    const tryN = (n) => {
      for (let want = need; want <= need + 6; want++) { // a little more room when the beds are not enough for everybody
        const idx = pickExact(short, n, want);
        if (!idx) return null;
        const homes = idx.map((i) => ({ p: short[i].p, check: short[i].check, cost: short[i].cost }));
        if (allocate(homes, a)) return homes;
      }
      return null;
    };
    if (a.homes) return tryN(a.homes);
    let best = null, score = Infinity;
    for (let n = 1; n <= Math.min(12, a.delegates, short.length); n++) {
      const h = tryN(n);
      const s = h ? h.reduce((t, x) => t + x.cost, 0) + n * (key === "price" ? 0.2 : 0.9) : Infinity;
      if (s < score) { best = h; score = s; }
    }
    return best;
  };
  const wrap = (key, title, homes) => {
    const parts = homes.map((h) => (showPrices ? priceParts(h.p) : null)), known = parts.filter(Boolean);
    const rent = Math.round(known.reduce((s, q) => s + q.rent * f, 0));
    return {
      key, title, homes, rent, priced: known.length, total: Math.round(known.reduce((s, q) => s + q.total * f, 0)),
      sleeps: homes.reduce((s, h) => s + sleeps(h.p), 0), beds: homes.reduce((s, h) => s + bedsOf(h.p), 0), over: a.budget && rent > a.budget ? rent - a.budget : 0,
    };
  };
  const plans = [], known = new Set();
  for (const [key, title] of [["match", "Best match"], ["price", "Lowest price"], ["near", "Closest to Congress"]]) {
    if (key === "price" && !showPrices) continue;
    const homes = solve(key);
    if (!homes) continue;
    const id = homes.map((h) => h.p.id).sort().join();
    if (known.has(id)) continue;
    known.add(id);
    plans.push(wrap(key, title, homes));
  }
  if (a.budget) plans.sort((x, y) => (x.over > 0) - (y.over > 0)); // plans within the budget first
  const most = [...pool].sort((x, y) => bedsOf(y.p) - bedsOf(x.p)).slice(0, a.homes || 12).reduce((s, x) => s + bedsOf(x.p), 0);
  return { plans, need, free, reason: plans.length ? "" : a.homes ? `${a.homes} ${a.homes === 1 ? "home" : "homes"} cannot give ${need} bedrooms at the moment (at most ${most}). Try more apartments.` : `Not enough free homes for ${need} bedrooms.` };
}
