import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";

// the site code uses Vite-style imports, so it is bundled for Node first
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "planner-")), "p.mjs");
const root = new URL("../../", import.meta.url);
await build({
  stdin: { contents: `export * from "./src/utils/planner.js"; export { draftOf, diffOf, applyPlaces } from "./src/components/admin/inlineEdit.js"; export { askRead } from "./src/utils/clientRequest.js";`, resolveDir: root.pathname },
  bundle: true, platform: "node", format: "esm", outfile: out, jsx: "automatic", define: { "import.meta.env": "{}" }, external: ["react", "react/jsx-runtime", "react-router-dom", "@supabase/supabase-js"], logLevel: "error",
  plugins: [{ name: "stub", setup(b) { b.onResolve({ filter: /^(react|react\/jsx-runtime|react-router-dom|lucide-react|@supabase\/supabase-js)$/ }, (a) => ({ path: a.path, namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "module.exports = new Proxy({}, { get: () => () => ({}) })", loader: "js" })); } }],
});
const P = await import(out);

const home = (id, beds, price, km, extra = {}) => ({ id, title: id, slug: id, location: "Davos Platz", address: "", propertyType: "Apartment", bedrooms: beds, bathrooms: 1, maxGuests: beds * 2, numericPrice: price, price: price ? `CHF ${price}` : "Price on request", amenities: [], highlights: [], stage: "available", nearbyPlaces: km == null ? [] : [{ type: "x", name: "Congress Centre", distance: `${km} km` }], ...extra });
const A = { ...P.EMPTY, delegates: 10, vip: 2, exec: 2, homes: 3 };

test("bedrooms: VIPs and executives alone, the others two per room", () => {
  assert.equal(P.bedroomsNeeded(A), 2 + 2 + 3);
  assert.equal(P.bedroomsNeeded({ delegates: 5, vip: 0, exec: 0 }), 3);
});
test("answers are checked", () => {
  assert.match(P.checkAnswer("vip", 11, A), /only 10/);
  assert.match(P.checkAnswer("exec", 9, A), /Only 8/);
  assert.match(P.checkAnswer("homes", 11, A), /more apartments than delegates/);
  assert.equal(P.checkAnswer("homes", 3, A), "");
  assert.match(P.checkAnswer("delegates", 0, A), /1 to 500/);
  assert.match(P.checkAnswer("delegates", "2.5", A), /1 to 500/);
  assert.match(P.checkDates("2027-01-20", "2027-01-18", "2026-12-27"), /after/);
  assert.match(P.checkDates("2026-01-20", "2027-01-18", "2026-12-27"), /past/);
});
test("pickExact finds the true cheapest set (compared with trying everything)", () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < 60; t++) {
    const items = Array.from({ length: 9 }, () => ({ beds: 1 + Math.floor(rnd() * 5), cost: 1 + Math.floor(rnd() * 50) }));
    const n = 1 + Math.floor(rnd() * 4), need = 2 + Math.floor(rnd() * 11);
    let best = Infinity;
    for (let m = 0; m < 512; m++) { const s = items.filter((_, i) => m & (1 << i)); if (s.length === n && s.reduce((a, x) => a + x.beds, 0) >= need) best = Math.min(best, s.reduce((a, x) => a + x.cost, 0)); }
    const got = P.pickExact(items, n, need);
    if (best === Infinity) assert.equal(got, null);
    else { assert.equal(got.length, n); assert.equal(new Set(got).size, n); assert.ok(got.reduce((a, i) => a + items[i].beds, 0) >= need); assert.equal(got.reduce((a, i) => a + items[i].cost, 0), best); }
  }
});
const LIST = [home("a", 3, 20000, 0.5), home("b", 2, 9000, 2), home("c", 2, 15000, 0.4), home("d", 3, 11000, 1.9), home("e", 4, 0, 0.8), home("f", 1, 5000, 1), home("sold", 5, 1000, 0.1, { stage: "sold" }), home("shop", 5, 1000, 0.1, { propertyType: "Shop" }), home("hidden", 5, 1000, 0.1, { visibleAgents: false })];
test("plans: right number of homes, enough rooms, everybody has a bed, no taken home", () => {
  const r = P.makePlans(LIST, A);
  assert.ok(r.plans.length >= 2);
  for (const p of r.plans) {
    assert.equal(p.homes.length, 3); assert.ok(p.beds >= r.need); assert.ok(p.sleeps >= 10);
    const n = p.homes.reduce((s, h) => s + h.people.vip + h.people.exec + h.people.other, 0); assert.equal(n, 10);
    p.homes.forEach((h) => { assert.ok(!["sold", "shop", "hidden"].includes(h.p.id)); assert.ok(h.people.vip + h.people.exec + Math.ceil(h.people.other / 2) <= P.bedsOf(h.p)); });
  }
  const cheap = r.plans.find((p) => p.key === "price");
  assert.deepEqual(cheap.homes.map((h) => h.p.id).sort(), ["b", "c", "d"]);
  assert.equal(cheap.priced, 3);
});
test("taken on these dates → not offered; impossible number of homes → clear reason", () => {
  const r = P.makePlans(LIST, A, { busy: new Set(["a"]) });
  r.plans.forEach((p) => assert.ok(!p.homes.some((h) => h.p.id === "a")));
  const no = P.makePlans(LIST, { ...A, homes: 1 });
  assert.equal(no.plans.length, 0); assert.match(no.reason, /cannot give 7 bedrooms/);
});
test("best fit without a number of homes; budget is compared; prices can be hidden", () => {
  const r = P.makePlans(LIST, { ...A, homes: null, budget: 20000 });
  assert.ok(r.plans.length); assert.ok(r.plans.some((p) => p.over > 0));
  P.makePlans(LIST, A, { showPrices: false }).plans.forEach((p) => { assert.equal(p.rent, 0); assert.notEqual(p.key, "price"); });
});
test("fast enough for 1,700 homes and 60 delegates", () => {
  const big = Array.from({ length: 1700 }, (_, i) => home(`h${i}`, 1 + (i % 7), 5000 + ((i * 977) % 60000), (i % 40) / 10));
  const t = Date.now(); const r = P.makePlans(big, { ...P.EMPTY, delegates: 60, vip: 10, exec: 20, homes: null });
  assert.ok(r.plans.length); assert.ok(Date.now() - t < 6000, `${Date.now() - t} ms`); console.log("   60 delegates, 1700 homes:", Date.now() - t, "ms");
});

/* ---------- editing in place ---------- */
const prop = { ...home("Haus", 3, 20000, 0.5), floorNumber: 2, highlights: ["View"], amenities: ["Wi-Fi"], nearbyPlaces: [{ type: "Landmark", name: "Congress Centre", distance: "0.5 km" }] };
test("inline edit: nothing changed → nothing saved", () => { const d = P.diffOf(prop, P.draftOf(prop)); assert.equal(d.count, 0); assert.deepEqual(d.changes, {}); });
test("inline edit: only the changed fields, cleaned and typed", () => {
  const d = P.diffOf(prop, { ...P.draftOf(prop), title: " Haus Süd ", bedrooms: "4", price: "33000", amenities: "Wi-Fi\nSauna\n\nSauna", floorNumber: "", km_congress: "0,7 km", km_promenade: "800 m" });
  assert.deepEqual(d.changes, { title: "Haus Süd", bedrooms: 4, price: "CHF 33'000", numericPrice: 33000, amenities: ["Wi-Fi", "Sauna"], floorNumber: null });
  assert.deepEqual(d.places, { congress: "0,7 km", promenade: "800 m" }); assert.deepEqual(d.errors, {});
  const near = P.applyPlaces(prop, d.places); assert.equal(near[0].distance, "0,7 km"); assert.equal(near[1].name, "Promenade 63");
});
test("inline edit: wrong values are refused", () => {
  const d = P.diffOf(prop, { ...P.draftOf(prop), title: "  ", bedrooms: "x", yearBuilt: "19", km_congress: "near" });
  assert.deepEqual(Object.keys(d.errors).sort(), ["bedrooms", "km_congress", "title", "yearBuilt"]); assert.deepEqual(d.changes, {});
});
