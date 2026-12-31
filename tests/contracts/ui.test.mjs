import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { VENDOR, STATES, amountRows, bookingAmounts, chf2, docsOf, invoicesOf, isHeld, isLate, isTodo, leftText, owedFor, partsOf, roomsSum, roomsText, sayOf, stateOf, stayAmounts, tabsOf } from "../../src/utils/bookings.js";
import { floorFact, ensuiteText } from "../../src/utils/rooms.js";
import { needPlan, needRead, needSay, newNeed, swapList } from "../../src/utils/planNeed.js";
import { fromText, groupsOf, sizeOf, sortHomes, stayHomes } from "../../src/utils/stays.js";
import { inkOnly } from "../../src/utils/signaturePicture.js";

const now = Date.parse("2026-12-30T12:00:00Z"), h = (n) => new Date(now + n * 36e5).toISOString();
const R = (status, x = {}) => ({ status, check_in: "2027-01-16", check_out: "2027-01-23", guests: 2, created_at: h(-3), offer_expires_at: h(40), ...x });

test("amounts: rent, cleaning, VAT on the rent, tax per guest and night, deposit apart", () => {
  const a = stayAmounts({ rent: 21400, nights: 7, guests: 2 });
  assert.deepEqual([a.clean, a.vat, a.tax, a.dep, a.inv, a.all], [250, 813.2, 82.6, 2140, 22545.8, 24685.8]);
  assert.equal(amountRows(a).reduce((s, x) => s + x[2], 0).toFixed(2), "22545.80"); assert.equal(stayAmounts({ rent: 0, nights: 7 }), null); assert.equal(stayAmounts({ rent: 100, nights: 7, guests: 1, deposit: 0 }).dep, 0);
  assert.equal(chf2(1234.5), "CHF 1'234.50"); assert.equal(bookingAmounts(R("pending", { properties: { numeric_price: 14000 } })).est, true); assert.equal(bookingAmounts(R("pending")), null);
});
test("the amounts of a contract are used as they are", () => {
  const a = bookingAmounts(R("accepted", { contract: { amounts: { nights: 7, guests: 2, rent: 2140000, cleaning: 25000, vat_rate: 3.8, vat: 81320, tax_rate: 5.9, tax: 8260, deposit: 214000, total: 2254580 } } }));
  assert.deepEqual([a.rent, a.inv, a.all], [21400, 22545.8, 24685.8]);
});
test("state, whose turn it is, and late requests", () => {
  const c = (state) => ({ contract: { state } });
  assert.deepEqual(["pending", "awaiting_vendor", "review", "offered", "accepted", "declined", "unavailable", "cancelled"].map((s) => stateOf(R(s), now)), ["req", "req", "req", "ok", "conf", "declined", "unavail", "released"]);
  assert.equal(stateOf(R("offered", { offer_expires_at: h(-1) }), now), "expired"); assert.equal(stateOf(R("cancelled", { closed_by: "admin" }), now), "lwith");
  assert.deepEqual([stateOf(R("accepted", c("client_signed"))), stateOf(R("accepted", c("final")))], ["signed", "booked"]); assert.ok(isHeld("conf") && !isHeld("ok"));
  assert.ok(isTodo(R("offered"), "a", now) && !isTodo(R("offered"), "l", now) && isTodo(R("accepted", c("client_signed")), "l", now) && !isTodo(R("accepted", c("client_signed")), "a", now));
  assert.ok(isLate(R("pending", { created_at: h(-49) }), now) && !isLate(R("pending"), now)); assert.equal(leftText(28 * 36e5), "1 day 4 h left"); assert.equal(leftText(-1), "Time is up");
});
test("every state has its words for both sides", () => {
  const all = [R("pending"), R("review"), R("offered"), R("accepted"), R("accepted", { contract: { state: "client_signed" } }), R("accepted", { contract: { state: "final" } }), R("declined"), R("expired"), R("unavailable"), R("cancelled"), R("cancelled", { closed_by: "admin" })];
  for (const r of all) for (const side of ["a", "l"]) { assert.ok(sayOf(r, side, now)?.join("").length > 10, r.status); assert.equal(partsOf(r, side, now).length, 4); assert.equal(docsOf(r, now).length, 3); assert.ok(STATES[stateOf(r, now)].t); }
  assert.deepEqual(invoicesOf({ invoices: [{ kind: "DEP", amount_minor: 100 }, { kind: "INV", amount_minor: 250, paid_at: h(0) }] }).map((v) => [v.kind, v.v, v.paid]), [["INV", 2.5, true], ["DEP", 1, false]]);
});
test("rooms: what is not recorded is to be confirmed, never 0", () => {
  assert.equal(roomsText(3, 0), "3 bedrooms · Bathrooms to confirm"); assert.equal(roomsSum([{ bedrooms: 3, bathrooms: 2 }, { bedrooms: 1, bathrooms: null }]), "4 bedrooms · 2 bathrooms + 1 home to confirm"); assert.equal(roomsSum([]), "Bedrooms to confirm · Bathrooms to confirm");
  assert.equal(floorFact(undefined), null); assert.equal(ensuiteText(undefined), ""); // the facts are still loading: pages must not break
});
test("IBAN of the vendor has a right check number", () => {
  const s = VENDOR.iban.replace(/\s/g, ""), n = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => c.charCodeAt(0) - 55); assert.equal([...n].reduce((m, d) => (m * 10 + Number(d)) % 97, 0), 1);
});
const home = (id, bedrooms, km, x = {}) => ({ id, title: `Home ${id}`, location: "Davos Dorf", propertyType: "Apartment", stage: "available", bedrooms, bathrooms: 1, maxGuests: bedrooms * 2, numericPrice: 10000 * bedrooms, nearbyPlaces: km ? [{ type: "Congress", name: "Congress Centre", distance: `${km} km` }] : [], ...x });
test("planner reads a sentence and only proposes free homes, each once", () => {
  const all = [home("a", 2, 0.5), home("b", 3, 0.6), home("c", 3, 0.7), home("d", 3, 0.2, { stage: "reserved" }), home("e", 3, 0.8)], [need] = [needRead(newNeed(), "20 people: 1 x 2-bedroom and 3 x 3-bedroom, max 15 minutes walk")].flat();
  assert.deepEqual([need.guests, need.size[2], need.size[3], need.walk], [20, 1, 3, 15]);
  const plan = needPlan(all, need), ids = JSON.stringify(plan).match(/"id":"[a-e]"/g).map((x) => x[6]); assert.ok(!ids.includes("d")); assert.deepEqual([...new Set(ids)].sort(), ["a", "b", "c", "e"]); assert.ok(needSay(need, plan).length > 20);
  assert.deepEqual(swapList(all, all[1], ["c"]).map((p) => p.id), ["e", "a"]); // same size first, never the taken one
});
test("accommodations: groups, prices only with full access", () => {
  const all = [home("a", 2, 1), home("b", 6, 2), home("c", 0, 0), home("s", 0, 0, { propertyType: "Studio" }), home("o", 0, 0, { propertyType: "Office" })], list = stayHomes(all);
  assert.deepEqual(list.map(sizeOf).sort(), ["2", "5", "ask", "studio"]); assert.equal(groupsOf(list).flatMap((g) => g[1]).length, 4); assert.equal(fromText(list, false), ""); assert.equal(fromText([all[0], all[1]], true), "from CHF 20'000"); assert.equal(sortHomes([all[1], all[0]], "low")[0].id, "a");
});
test("no page asks the browser to write a contract, a signature or a payment", () => {
  const files = ["src/services/bookings.js", "src/pages/BookingPage.jsx", "src/components/v40/BookingSheets.jsx"].map((f) => fs.readFileSync(f, "utf8")).join("\n"); assert.ok(!/\.(insert|update|upsert|delete)\(/.test(files)); assert.ok(!/iframe|dangerouslySetInnerHTML/.test(files));
});
test("photo of a signature: paper becomes transparent, ink stays", () => {
  const px = (v) => [v, v, v, 255], v = Uint8ClampedArray.from([...Array(200)].flatMap((_, i) => px(i % 10 === 5 ? 20 : 215))); inkOnly(v);
  assert.equal(v[3], 0); assert.equal(v[5 * 4 + 3], 255); // paper, ink
});
test("design 41: tabs and parts say what is open now; an unpaid invoice is not finished", () => {
  const all = ["pending", "review", "offered", "accepted", "declined", "expired", "unavailable", "cancelled"].map((x) => R(x)).concat([R("accepted", { contract: { state: "issued" } }), R("accepted", { contract: { state: "client_signed" } }), R("accepted", { contract: { state: "final" } })]);
  for (const r of all) for (const side of ["a", "l"]) for (const v of Object.values(tabsOf(r, side, now))) assert.ok(v.length === 2 && v[0] && v[1] && v[1].length <= 14, `${r.status} ${v}`);
  const inv = (a, b) => R("accepted", { contract: { state: "final" }, invoices: [{ kind: "INV", amount_minor: 1, due_on: "2027-01-04", paid_at: a }, { kind: "DEP", amount_minor: 1, due_on: "2027-01-04", paid_at: b }] });
  assert.deepEqual([inv(null, null), inv(h(0), null), inv(h(0), h(0))].map((r) => tabsOf(r, "a", now).booking), [["2 invoices to pay", "2 to pay"], ["1 invoice to pay", "1 to pay"], ["Everything is paid", "All paid"]]);
  assert.equal(tabsOf(inv(null, null), "l", now).booking[0], "2 invoices not paid yet"); assert.equal(owedFor(inv(h(0), null), "bkInv"), undefined); assert.equal(owedFor(inv(h(0), null), "bkDep").due_on, "2027-01-04"); assert.equal(owedFor(inv(null, null), "bkTop"), undefined);
  assert.equal(tabsOf(R("offered"), "a", now).booking[0], "Request accepted"); // the dates are only reserved once the contract is accepted
  assert.deepEqual(tabsOf(R("pending"), "a", now, { rooms: "4 bedrooms", photos: 29 }).info, ["4 bedrooms · 29 photos", "29 photos"]); assert.equal(tabsOf(R("pending"), "a", now).info[1], "Details");
});
