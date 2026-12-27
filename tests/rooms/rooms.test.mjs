import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { FLOOR_OPTIONS, bathText, checkEnsuite, checkFloor, checkFloors, ensuiteText, floorFact, floorKind, floorName, floorShort, roomError, withValue } from "../../src/utils/rooms.js";
import { diffOf, draftOf } from "../../src/components/admin/inlineEdit.js";
import { TOOLS } from "../../server/ai/tools.js";
import { fakeSb } from "../ai/fakes.mjs";

test("the type decides the field; never both", () => {
  assert.deepEqual(["Apartment", "Chalet", "Bungalow", "Villa", "House", "Penthouse", "Studio", "Entire hotel room", "Office", "Land", ""].map(floorKind), ["floor", "floors", "floors", "floors", "floors", "floor", "floor", "floor", "floor", "", "floor"]);
  const both = { floorNumber: 2, numberOfFloors: 3 }; assert.deepEqual([floorFact({ propertyType: "Apartment", ...both }).label, floorFact({ propertyType: "Apartment", ...both }).value], ["Floor", "Second Floor"]); assert.deepEqual([floorFact({ propertyType: "Bungalow", ...both }).label, floorFact({ propertyType: "Bungalow", ...both }).value], ["Number of Floors", "3 Floors"]);
});
test("names, and nothing at all for what is not entered; ground floor and 0 en-suite are real answers", () => {
  assert.deepEqual([-2, -1, 0, 1, 5, 11, 12, 22].map(floorName), ["Basement 2", "Basement", "Ground Floor", "First Floor", "Fifth Floor", "11th Floor", "12th Floor", "22nd Floor"]); assert.deepEqual([0, 2, -1].map(floorShort), ["Ground Floor", "Floor 2", "Basement"]);
  for (const v of [null, undefined, "", "x"]) { assert.equal(floorName(v), ""); assert.equal(floorFact({ propertyType: "Apartment", floorNumber: v }), null); assert.equal(ensuiteText({ bathrooms: 4, ensuiteBathrooms: v }), ""); } assert.equal(floorFact({ propertyType: "Chalet", floorNumber: 2 }), null);
  assert.equal(floorFact({ propertyType: "Apartment", floorNumber: 0 }).value, "Ground Floor"); assert.equal(bathText({ bathrooms: 4, ensuiteBathrooms: 2 }), "4 Bathrooms (En-suite: 2)"); assert.equal(bathText({ bathrooms: 4 }), "4 Bathrooms"); assert.equal(bathText({ bathrooms: 1, ensuiteBathrooms: 0 }), "1 Bathroom (En-suite: 0)"); assert.equal(bathText({ bathrooms: 0, ensuiteBathrooms: null }), "");
  assert.equal(floorFact({ propertyType: "Chalet", numberOfFloors: 1 }).value, "1 Floor"); assert.equal(FLOOR_OPTIONS[1][1], "Basement"); assert.equal(withValue(FLOOR_OPTIONS, 40, floorName).at(-1)[1], "40th Floor");
});
test("rules of the form", () => {
  assert.deepEqual([checkEnsuite("", 4), checkEnsuite("0", 4), checkEnsuite("4", 4)], ["", "", ""]); assert.match(checkEnsuite("5", 4), /cannot be more than all bathrooms \(4\)/); for (const x of ["-1", "1.5", "two"]) assert.match(checkEnsuite(x, 4), /whole number/); assert.match(checkFloors("0"), /1 to/); assert.equal(checkFloor("-1"), ""); assert.match(checkFloor("2.5"), /whole/);
});
test("inline edit: en-suite alone, empty again, too many, and fewer bathrooms than en-suite", () => {
  const p = { propertyType: "Apartment", title: "A", location: "Davos", bathrooms: 4, ensuiteBathrooms: 2, floorNumber: null }, d = draftOf(p), go = (x) => diffOf(p, { ...d, ...x });
  assert.deepEqual(go({ ensuiteBathrooms: "3" }).changes, { ensuiteBathrooms: 3 }); assert.deepEqual(go({ ensuiteBathrooms: "" }).changes, { ensuiteBathrooms: null }); assert.deepEqual(go({ ensuiteBathrooms: "0", floorNumber: "0" }).changes, { floorNumber: 0, ensuiteBathrooms: 0 });
  assert.match(go({ ensuiteBathrooms: "5" }).errors.ensuiteBathrooms, /cannot be more/); assert.match(go({ bathrooms: "1" }).errors.ensuiteBathrooms, /\(2\) cannot be more than all bathrooms \(1\)/); assert.equal(Object.keys(go({ bathrooms: "2" }).errors).length, 0); assert.equal(Object.keys(go({ title: "B" }).errors).length, 0);
});
test("the assistant follows the same rules", async () => {
  const row = { id: "x", bathrooms: 4, ensuite_bathrooms: 2 }, ctx = (type) => ({ role: "admin", page: null, sb: fakeSb({ properties: [row] }), catalog: async () => [{ id: "x", slug: "x", title: "X", propertyType: type }] }), prep = (type, a) => TOOLS.update_property.prepare(ctx(type), { property: "X", ...a }).then((r) => r.details, (e) => e.message);
  assert.deepEqual(await prep("Apartment", { floor: 2 }), [["Floor", "empty → Second Floor"]]); assert.match(await prep("Chalet", { floor: 2 }), /has a number of floors/); assert.match(await prep("Apartment", { number_of_floors: 2 }), /has a floor/); assert.match(await prep("Apartment", { ensuite_bathrooms: 5 }), /cannot be more/); assert.match(await prep("Apartment", { bathrooms: 1, ensuite_bathrooms: 2 }), /cannot be more/);
});

const sql = (f) => fs.readFileSync(new URL(`../../supabase/${f}`, import.meta.url), "utf8");
test("database: old properties stay untouched and empty; wrong values are refused; only the admin may write; private links get the facts", async () => {
  const { pgcrypto } = await import("@electric-sql/pglite/contrib/pgcrypto"), db = new PGlite({ extensions: { pgcrypto } }), bad = (q) => db.query(q).then(() => "", (e) => e.message);
  await db.exec(`create role anon; create role authenticated; create schema extensions; create extension pgcrypto schema extensions;
    create table public.properties (id int primary key, title text, location text, address text, property_type text, status text, price text, price_in_proposals boolean default true, archived_at timestamptz, bedrooms int, bathrooms int default 0, max_guests int, size text, short_description text, full_description text, amenities text[], highlights text[], floor int, total_floors int);
    create table public.property_links (token_hash text, property_id int, revoked_at timestamptz, expires_at timestamptz); create table public.property_images (property_id int, url text, label text, sort_order int, visible_proposals boolean);
    insert into public.properties (id, title, property_type, bathrooms, floor, full_description, max_guests) values (1, 'A', 'Apartment', 4, 7, 'On the third floor, 2 en-suite', 8), (2, 'B', 'Chalet', null, null, 'x', 4);
    insert into public.property_links values (encode(extensions.digest('tok', 'sha256'), 'hex'), 1, null, null);`);
  const f3 = sql("schema_booking_fix3.sql"), i = f3.indexOf("create or replace function public.get_shared_property"); await db.exec(f3.slice(i, f3.indexOf("grant execute", i)));
  const before = (await db.query("select * from public.properties order by id")).rows; for (let n = 0; n < 2; n++) await db.exec(sql("schema_rooms_fix34.sql"));
  const after = (await db.query("select * from public.properties order by id")).rows; after.forEach((r, n) => { const { floor_number, number_of_floors, ensuite_bathrooms, ...rest } = r; assert.deepEqual([floor_number, number_of_floors, ensuite_bathrooms], [null, null, null]); assert.deepEqual(rest, before[n]); });
  assert.equal(await bad("update public.properties set ensuite_bathrooms = 4, floor_number = -1 where id = 1"), ""); assert.equal(await bad("update public.properties set ensuite_bathrooms = 0 where id = 2"), "");
  for (const [q, t] of [["ensuite_bathrooms = 5 where id = 1", /En-suite/], ["ensuite_bathrooms = -1 where id = 1", /En-suite/], ["bathrooms = 3 where id = 1", /En-suite/], ["ensuite_bathrooms = 1 where id = 2", /En-suite/], ["number_of_floors = 0 where id = 2", /Number of Floors/], ["floor_number = 999 where id = 1", /^Floor/]]) { const m = await bad(`update public.properties set ${q}`); assert.match(m, /check constraint/); assert.match(roomError(m), t); } assert.equal(roomError("duplicate key"), "");
  const l = (await db.query("select public.get_shared_property('tok') as r")).rows[0].r; assert.deepEqual([l.bathrooms, l.ensuite_bathrooms, l.floor_number, l.max_guests], [4, 4, -1, 8]);
  await db.exec("alter table public.properties enable row level security; grant select, update on public.properties to authenticated; create policy r on public.properties for select to authenticated using (true); create policy w on public.properties for update to authenticated using (current_setting('app.admin', true) = '1'); set role authenticated"); assert.equal((await db.query("update public.properties set floor_number = 3 where id = 1 returning id")).rows.length, 0); await db.exec("set app.admin = '1'"); assert.equal((await db.query("update public.properties set floor_number = 3 where id = 1 returning id")).rows.length, 1);
});
