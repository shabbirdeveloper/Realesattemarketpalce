import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { NO_SOURCE, cleanLink, hasSource, sameSource, siteOf, sourceWords, toSource, toSourceRow } from "../../src/utils/propertySource.js";

test("links: web addresses only, https is added, nothing dangerous becomes clickable", () => {
  assert.deepEqual(cleanLink("  airbnb.com/rooms/1 "), { value: "https://airbnb.com/rooms/1", error: "" }); assert.equal(cleanLink("http://a.ch").value, "http://a.ch"); assert.deepEqual(cleanLink(null), { value: "", error: "" });
  for (const x of ["javascript:alert(1)", "JavaScript:alert(1)//a.ch", "data:text/html,x", "ftp://a.ch/x", "hello", "two words.ch", "https://user:pw@a.ch", "file:///c:/x", `https://a.ch/${"x".repeat(2000)}`]) { assert.match(cleanLink(x).error, /full web address/, x); assert.equal(siteOf(x), "", x); }
  assert.equal(siteOf("https://www.airbnb.com/rooms/1?x=2"), "airbnb.com"); assert.equal(siteOf(""), "");
});
test("values of the form and of the database", () => {
  const s = { referenceLink: "airbnb.com/1", companyName: " ACME AG ", ownerName: "" };
  assert.deepEqual(toSourceRow("p", s), { property_id: "p", reference_link: "https://airbnb.com/1", company_name: "ACME AG", owner_name: null }); assert.deepEqual(toSource({ company_name: "X" }), { ...NO_SOURCE, companyName: "X" });
  assert.ok(hasSource(s) && !hasSource(NO_SOURCE) && !hasSource(undefined)); assert.ok(sameSource(s, { ...s, companyName: "ACME AG" }) && !sameSource(s, NO_SOURCE)); assert.match(sourceWords(s), /acme ag/); assert.equal(sourceWords(undefined), "");
});
test("database: only the admin reads and writes; agents and visitors get nothing; changes are logged; deleting a property deletes its row", async () => {
  const db = new PGlite(), A = "00000000-0000-4000-8000-0000000000ad", G = "00000000-0000-4000-8000-0000000000a1", P = "20000000-0000-4000-8000-000000000001", P2 = "20000000-0000-4000-8000-000000000002";
  await db.exec(`create role anon; create role authenticated; create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$; grant usage on schema auth to anon, authenticated;
    create table public.properties (id uuid primary key, title text); create table public.audit_logs (id uuid default gen_random_uuid(), actor uuid, action text, entity text, entity_id text, detail jsonb); alter table public.audit_logs enable row level security;
    create function public.is_admin() returns boolean language sql stable security definer as $$ select auth.uid() = '${A}'::uuid $$; alter default privileges in schema public grant all on tables to anon, authenticated;
    insert into public.properties values ('${P}', 'A'), ('${P2}', 'B');`);
  const sql = fs.readFileSync(new URL("../../supabase/schema_source_fix36.sql", import.meta.url), "utf8"); await db.exec(sql);
  const q = async (role, uid, text) => { await db.exec(`reset role; select set_config('app.uid', '${uid}', false); set role ${role};`); try { return (await db.query(text)).rows; } catch (e) { return e.message; } finally { await db.exec("reset role"); } };
  const up = (id, l, c, o) => `insert into public.property_sources (property_id, reference_link, company_name, owner_name) values ('${id}', ${l}, ${c}, ${o}) on conflict (property_id) do update set reference_link = excluded.reference_link, company_name = excluded.company_name, owner_name = excluded.owner_name returning *`;
  const r = (await q("authenticated", A, up(P, "'https://airbnb.com/1'", "' ACME '", "''")))[0]; assert.deepEqual([r.company_name, r.owner_name, r.updated_by], ["ACME", null, A]);
  assert.deepEqual(await q("authenticated", G, "select * from public.property_sources"), []); assert.match(await q("anon", "", "select * from public.property_sources"), /permission denied/);
  assert.match(await q("authenticated", G, up(P2, "null", "'x'", "null")), /row-level security/); assert.deepEqual(await q("authenticated", G, "update public.property_sources set owner_name = 'me' returning *"), []); assert.deepEqual(await q("authenticated", G, "delete from public.property_sources returning *"), []); assert.match(await q("anon", "", up(P2, "null", "'x'", "null")), /permission denied/);
  for (const bad of ["'javascript:alert(1)'", "'airbnb'", "'https://a b'"]) assert.match(await q("authenticated", A, up(P2, bad, "null", "null")), /check constraint/);
  await q("authenticated", A, up(P, "'https://airbnb.com/1'", "'ACME'", "'Anna'")); await q("authenticated", A, up(P, "'https://airbnb.com/1'", "'ACME'", "'Anna'"));
  const log = (await db.query("select action, actor, detail from public.audit_logs order by detail::text")).rows; assert.equal(log.length, 2); assert.ok(log.every((x) => x.action === "property.source" && x.actor === A)); assert.deepEqual(log.map((x) => x.detail.changes.owner_name).filter(Boolean), [{ from: null, to: "Anna" }]);
  await db.exec(sql); assert.equal((await db.query("select owner_name from public.property_sources")).rows[0].owner_name, "Anna"); // running it again keeps everything
  await db.exec(`delete from public.properties where id = '${P}'`); assert.equal((await db.query("select * from public.property_sources")).rows.length, 0);
});
test("the three fields never travel with the property itself", () => {
  const root = new URL("../../", import.meta.url), walk = (d) => fs.readdirSync(new URL(d, root), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}${e.name}/`) : [`${d}${e.name}`])).filter((f) => /\.jsx?$/.test(f));
  const may = ["src/services/propertySources.js", "src/utils/propertySource.js", "src/hooks/usePropertySources.js", "src/components/admin/SourceFields.jsx", "src/components/admin/PropertyTable.jsx", "src/pages/admin/AdminPropertyForm.jsx", "src/pages/admin/AdminDashboard.jsx"];
  const hit = [...walk("src/"), ...walk("server/"), ...walk("api/")].filter((f) => /property_sources|reference_link|referenceLink|usePropertySources|propertySource/.test(fs.readFileSync(new URL(f, root), "utf8")));
  assert.deepEqual(hit.filter((f) => !may.includes(f.split(path.sep).join("/"))), []);
});
