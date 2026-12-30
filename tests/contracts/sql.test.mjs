import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

/* Contracts, signatures, invoices: runs the real SQL of the project (booking base tables cut out of schema_booking.sql) in a small Postgres. */
const db = new PGlite({ extensions: { btree_gist, pgcrypto } });
const sql = (f) => fs.readFileSync(new URL(`../../supabase/${f}`, import.meta.url), "utf8");
const U = { admin: "00000000-0000-4000-8000-0000000000ad", a1: "00000000-0000-4000-8000-0000000000a1", a2: "00000000-0000-4000-8000-0000000000a2" };
const A = { a1: "10000000-0000-4000-8000-0000000000a1", a2: "10000000-0000-4000-8000-0000000000a2" };
const P = (n) => `20000000-0000-4000-8000-00000000000${n}`, D = (n) => `30000000-0000-4000-8000-00000000000${n}`;
const KEY = "k".repeat(40), IN = "2027-01-16", OUT = "2027-01-23";
const as = async (who) => { await db.exec(`reset role; select set_config('app.uid', '${who ? U[who] : ""}', false); set role ${who === null ? "postgres" : who ? "authenticated" : "anon"};`); };
const q = async (who, text, args) => { await as(who); try { return (await db.query(text, args)).rows; } catch (e) { return { error: e.message }; } finally { await db.exec("reset role"); } };
const one = async (who, text, args) => { const r = await q(who, text, args); if (r.error) throw new Error(r.error); return r[0]; };
const req = (who, p, d = D(1), i = IN, o = OUT) => q(who, "select public.create_booking_request($1,$2,$3,4,'',$4) as r", [p, i, o, d]);
const status = async (id) => (await one(null, "select status from public.booking_requests where id=$1", [id])).status;
let old;
test.before(async () => {
  const base = sql("schema_booking.sql");
  const cut = (from, to) => { const i = base.indexOf(from), j = base.indexOf(to, i); assert.ok(i >= 0 && j > i, from); return base.slice(i, j); };
  await db.exec(`
    create extension btree_gist; create schema extensions; create extension pgcrypto schema extensions;
    create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth, extensions to anon, authenticated; grant execute on all functions in schema auth to anon, authenticated;
    create table public.agents (id uuid primary key, user_id uuid, name text, approved boolean, suspended_at timestamptz);
    create table public.properties (id uuid primary key, title text, bedrooms int, bathrooms int, max_guests int, numeric_price numeric, vendor_code text, address text, location text, property_type text, visible_agents boolean default true, archived_at timestamptz, updated_at timestamptz default now());
    create function public.is_admin() returns boolean language sql stable as $$ select auth.uid() = '${U.admin}'::uuid $$;
    create function public.current_agent_id() returns uuid language sql stable security definer as $$ select id from public.agents where user_id = auth.uid() $$;
    create function public.is_active_agent() returns boolean language sql stable security definer as $$ select exists (select 1 from public.agents where user_id = auth.uid() and approved and suspended_at is null) $$;
    create function public.can_see_property(p_id uuid) returns boolean language sql stable as $$ select true $$;
    create table public.app_settings (key text primary key, value text not null, updated_at timestamptz not null default now());`);
  await db.exec(cut("create table if not exists public.inventory_groups", "create table if not exists public.rate_cards"));
  await db.exec(cut("create table if not exists public.delegations", "create table if not exists public.price_requests"));
  await db.exec("alter table public.delegations add proposal_status text not null default 'none'; create table public.quotations (id uuid, delegation_id uuid, client_status text);");
  await db.exec(cut("create table if not exists public.bookings", "-- ============================================================\n-- 6)"));
  await db.exec("alter table public.bookings add payment_status text default 'awaiting';");
  await db.exec(cut("create table if not exists public.notifications", "create or replace function public.shortlist_count").replace(/-- "N other[\s\S]*$/, ""));
  await db.exec(`insert into auth.users values ('${U.admin}'), ('${U.a1}'), ('${U.a2}');
    insert into public.agents values ('${A.a1}','${U.a1}','One',true,null), ('${A.a2}','${U.a2}','Two',true,null);
    insert into public.properties (id,title,bedrooms,bathrooms,max_guests,numeric_price) values ${[1, 2, 3, 4, 5, 6].map((n) => `('${P(n)}','Haus ${n}',3,2,6,${n === 4 ? 0 : 21000})`).join(",")};
    insert into public.delegations (id,agent_id,name,proposal_status) values ('${D(1)}','${A.a1}','D1','approved'), ('${D(2)}','${A.a2}','D2','approved'), ('${D(3)}','${A.a1}','D3','pending');
    insert into public.delegation_items (delegation_id,property_id,check_in,check_out) select d.id, p.id, '${IN}', '${OUT}' from public.delegations d, public.properties p;`);
  for (let i = 0; i < 2; i++) { await db.exec(sql("schema_requests_fix31.sql")); await db.exec(sql("schema_inline_fix30.sql")); } // safe to re-run
  old = (await one("a1", "select public.create_booking_request($1,$2,$3,2,'',$4) as r", [P(6), IN, OUT, D(1)])).r; await one("admin", "select public.admin_make_offer($1, 1000000)", [old.id]);
  for (let i = 0; i < 2; i++) await db.exec(sql("schema_contracts_fix35.sql"));
  await db.exec(`select public.set_worker_secret('${KEY}')`);
});

const contract = (who, id) => one(who, "select * from public.booking_contracts where request_id=$1", [id]);
const sign = (who, id, name = "Ali Khan", img = null) => q(who, "select public.sign_contract($1,$2,$3) as r", [id, name, img]);
const bell = (who) => q(null, "select title, body, link from public.notifications where " + (who === "admin" ? "audience='admins'" : `recipient='${U[who]}'`) + " order by created_at desc, id");
let r;

test("a request that was open before fix35 has a contract draft", async () => {
  const c = await contract("a1", old.id);
  assert.equal(c.state, "draft"); assert.match(c.number, /^C-\d{6}-[0-9A-F]{5}$/);
});
test("offer → draft with every amount: cleaning, VAT on the rent, visitor's tax, deposit", async () => {
  r = (await req("a1", P(1)))[0].r;
  await one("admin", "select public.admin_make_offer($1, 2100000)", [r.id]);
  const c = await contract("a1", r.id), a = c.amounts;
  assert.equal(c.state, "draft"); assert.equal(c.client_name, "D1"); assert.equal(c.facts.title, "Haus 1");
  assert.deepEqual([a.nights, a.guests, a.rent, a.cleaning, a.vat, a.tax, a.deposit, a.total], [7, 4, 2100000, 25000, 79800, 16520, 210000, 2221320]);
  assert.match((await sign("a1", r.id)).error, /NOT_OPEN/); // not accepted yet
});
test("others see nothing, nobody writes directly", async () => {
  for (const t of ["booking_contracts", "booking_invoices"]) {
    assert.equal((await q("a2", `select * from public.${t}`)).length, 0);
    assert.match((await q("", `select * from public.${t}`)).error, /permission denied/);
    assert.match((await q("a1", `delete from public.${t}`)).error, /permission denied/);
    assert.match((await q("admin", `delete from public.${t}`)).error, /permission denied/);
  }
  assert.match((await q("a1", "update public.booking_contracts set state='final'")).error, /permission denied/);
  assert.match((await sign("a2", r.id)).error, /NOT_ALLOWED/);
  assert.match((await sign("", r.id)).error, /permission denied/);
  for (const f of ["contract_log(gen_random_uuid(),'x','x','both','x')", "contract_amounts(1,1,1,'2027-01-01','2027-01-02')", "expire_offers()"]) assert.match((await q("a1", `select public.${f}`)).error, /permission denied/);
});
test("accept → issued; both sides may withdraw until the first signature, and the dates are free again", async () => {
  const x = (await req("a1", P(2)))[0].r;
  await one("admin", "select public.admin_make_offer($1, 500000)", [x.id]);
  assert.equal((await one("a1", "select public.respond_offer($1,true) as r", [x.id])).r, "accepted");
  assert.equal((await contract("a1", x.id)).state, "issued");
  assert.match((await req("a2", P(2), D(2))).error, /TAKEN/);
  assert.match((await q("a2", "select public.cancel_booking_request($1)", [x.id])).error, /NOT_ALLOWED/);
  await one("a1", "select public.cancel_booking_request($1)", [x.id]);
  assert.equal((await contract("a1", x.id)).state, "void"); assert.equal(await status(x.id), "cancelled");
  assert.equal((await one(null, "select closed_by from public.booking_requests where id=$1", [x.id])).closed_by, "agent");
  assert.ok((await req("a2", P(2), D(2)))[0].r.id);
  assert.match((await sign("a1", x.id)).error, /NOT_OPEN/);
});
test("client signs: names and pictures are checked; then nobody can withdraw or change the client", async () => {
  await one("a1", "select public.respond_offer($1,true)", [r.id]);
  await one("a1", "select public.set_booking_people($1,'Ministry of Trade','a@b.ch',array['Ann','',''])", [r.id]);
  assert.match((await q("a1", "select public.set_booking_people($1,null,'nope')", [r.id])).error, /BAD_EMAIL/);
  assert.match((await q("a2", "select public.set_booking_people($1,'x')", [r.id])).error, /NOT_ALLOWED/);
  assert.match((await sign("admin", r.id, "Boss Person")).error, /NOT_OPEN/); // the client signs first
  assert.match((await sign("a1", r.id, "A")).error, /BAD_NAME/);
  assert.match((await sign("a1", r.id, "<b>x</b>")).error, /BAD_NAME/);
  assert.match((await sign("a1", r.id, "Ali Khan", "data:image/svg+xml;base64,AAAA")).error, /BAD_IMAGE/);
  assert.equal((await sign("a1", r.id, "  Ali   Khan ", "data:image/png;base64,iVBORw0KGgo="))[0].r, "client_signed");
  const c = await contract("a1", r.id);
  assert.equal(c.client_sign.name, "Ali Khan"); assert.equal(c.client_sign.kind, "physical"); assert.equal(c.client_sign.user, U.a1); assert.equal(c.fingerprint.length, 64);
  assert.match((await sign("a1", r.id)).error, /NOT_OPEN/);
  for (const w of ["a1", "admin"]) assert.match((await q(w, "select public.cancel_booking_request($1)", [r.id])).error, /SIGNED/);
  assert.equal(await status(r.id), "accepted"); assert.equal((await one(null, "select closed_by from public.booking_requests where id=$1", [r.id])).closed_by, null);
  assert.match((await q("a1", "select public.set_booking_people($1,'Somebody else')", [r.id])).error, /SIGNED/);
  await one("a1", "select public.set_booking_people($1,null,null,array['Ann','Bob','Cem'])", [r.id]);
  assert.equal((await bell("admin"))[0].title, "Contract signed by the client");
});
test("a contract that was changed after the first signature cannot be completed", async () => {
  await db.exec(`update public.booking_contracts set amounts = jsonb_set(amounts,'{total}','1') where request_id='${r.id}'`);
  assert.match((await sign("admin", r.id, "Boss Person")).error, /CHANGED/);
  await db.exec(`update public.booking_contracts set amounts = jsonb_set(amounts,'{total}','2221320') where request_id='${r.id}'`);
});
test("landlord signs → final, two invoices, due in 2 working days; only the admin marks them as paid", async () => {
  assert.equal((await sign("admin", r.id, "Boss Person"))[0].r, "final");
  assert.match((await sign("admin", r.id, "Boss Person")).error, /NOT_OPEN/);
  const inv = await q("a1", "select *, extract(isodow from due_on) w from public.booking_invoices where request_id=$1 order by kind", [r.id]);
  assert.deepEqual(inv.map((i) => [i.kind, Number(i.amount_minor)]), [["DEP", 210000], ["INV", 2221320]]);
  assert.match(inv[1].number, /^INV-\d{6}-/); assert.ok(Number(inv[0].w) < 6);
  assert.equal((await q("a2", "select * from public.booking_invoices")).length, 0);
  const stage = async () => (await q("a1", "select * from public.property_stages()")).find((x) => x.property_id === P(1)).stage;
  assert.equal(await stage(), "reserved");
  assert.match((await q("a1", "select public.mark_booking_invoice($1,true)", [inv[0].id])).error, /NOT_ALLOWED/);
  for (const i of inv) await one("admin", "select public.mark_booking_invoice($1,true)", [i.id]);
  assert.equal(await stage(), "booked");
  await one("admin", "select public.mark_booking_invoice($1,false)", [inv[0].id]); assert.equal(await stage(), "reserved");
  const log = (await q("a1", "select status from public.booking_request_log where request_id=$1 order by id", [r.id])).map((x) => x.status);
  assert.deepEqual(log, ["pending", "offered", "accepted", "signed", "booked", "invoices", "paid", "paid", "unpaid"]);
  const b = await bell("a1"); assert.ok(b.some((x) => x.title === "Invoices issued"));
  assert.ok(b.filter((x) => x.body.startsWith("Haus 1")).every((x) => x.link === `/booking/${r.id}`));
});
test("no deposit → one invoice", async () => {
  const x = (await req("a1", P(3)))[0].r;
  await one("admin", "select public.admin_make_offer($1, 500000, 0)", [x.id]);
  await one("a1", "select public.respond_offer($1,true)", [x.id]); await sign("a1", x.id); await sign("admin", x.id, "Boss Person");
  assert.equal((await q("a1", "select * from public.booking_invoices where request_id=$1", [x.id])).length, 1);
});
test("2 days without an answer: the agent is told once; a late offer expires and its contract is void", async () => {
  const x = (await req("a1", P(5)))[0].r;
  await db.exec(`update public.booking_requests set created_at = now() - interval '49 hours' where id='${x.id}'; select public.expire_offers(); select public.expire_offers();`);
  assert.equal((await bell("a1")).filter((b) => b.title.startsWith("No answer")).length, 1);
  await one("admin", "select public.admin_make_offer($1, 500000)", [x.id]);
  await db.exec(`update public.booking_requests set offer_expires_at = now() - interval '1 minute' where id='${x.id}'; select public.expire_offers();`);
  assert.equal((await contract("a1", x.id)).state, "void");
  await one("admin", "select public.admin_make_offer($1, 600000)", [x.id]); // offered again → new draft
  const c = await contract("a1", x.id); assert.equal(c.state, "draft"); assert.equal(c.amounts.rent, 600000);
});
