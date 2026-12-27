import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

/* Runs the real SQL of the project (booking base tables cut out of schema_booking.sql) in a small Postgres. */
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

test.before(async () => {
  const base = sql("schema_booking.sql");
  const cut = (from, to) => { const i = base.indexOf(from), j = base.indexOf(to, i); assert.ok(i >= 0 && j > i, from); return base.slice(i, j); };
  await db.exec(`
    create extension btree_gist; create schema extensions; create extension pgcrypto schema extensions;
    create role anon; create role authenticated; create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    grant usage on schema auth, extensions to anon, authenticated; grant execute on all functions in schema auth to anon, authenticated;
    create table public.agents (id uuid primary key, user_id uuid, name text, approved boolean, suspended_at timestamptz);
    create table public.properties (id uuid primary key, title text, bedrooms int, bathrooms int, max_guests int, numeric_price numeric, vendor_code text, visible_agents boolean default true, archived_at timestamptz, updated_at timestamptz default now());
    create function public.is_admin() returns boolean language sql stable as $$ select auth.uid() = '${U.admin}'::uuid $$;
    create function public.current_agent_id() returns uuid language sql stable security definer as $$ select id from public.agents where user_id = auth.uid() $$;
    create function public.is_active_agent() returns boolean language sql stable security definer as $$ select exists (select 1 from public.agents where user_id = auth.uid() and approved and suspended_at is null) $$;
    create function public.can_see_property(p_id uuid) returns boolean language sql stable as $$ select true $$;
    create table public.profiles (id uuid primary key, role text);
    create table public.property_images (property_id uuid, url text);
    create table public.app_settings (key text primary key, value text not null, updated_at timestamptz not null default now());`);
  await db.exec(cut("create table if not exists public.inventory_groups", "create table if not exists public.rate_cards"));
  await db.exec(cut("create table if not exists public.delegations", "create table if not exists public.price_requests"));
  await db.exec("alter table public.delegations add proposal_status text not null default 'none', add proposal_sent_at timestamptz, add proposal_decided_at timestamptz; create table public.quotations (id uuid, delegation_id uuid, client_status text);");
  await db.exec(cut("create table if not exists public.bookings", "-- ============================================================\n-- 6)"));
  await db.exec("alter table public.bookings add payment_status text default 'awaiting', add payment_deadline date;");
  await db.exec(cut("create table if not exists public.notifications", "create or replace function public.shortlist_count").replace(/-- "N other[\s\S]*$/, ""));
  await db.exec(`insert into auth.users values ('${U.admin}'), ('${U.a1}'), ('${U.a2}');
    insert into public.agents values ('${A.a1}','${U.a1}','One',true,null), ('${A.a2}','${U.a2}','Two',true,null);
    insert into public.properties (id,title,bedrooms,bathrooms,max_guests,numeric_price) values ${[1, 2, 3, 4, 5, 6].map((n) => `('${P(n)}','Haus ${n}',3,2,6,${n === 4 ? 0 : 21000})`).join(",")};
    insert into public.delegations (id,agent_id,name,proposal_status) values ('${D(1)}','${A.a1}','D1','approved'), ('${D(2)}','${A.a2}','D2','approved'), ('${D(3)}','${A.a1}','D3','pending');
    insert into public.delegation_items (delegation_id,property_id,check_in,check_out) select d.id, p.id, '${IN}', '${OUT}' from public.delegations d, public.properties p;`);
  await db.exec(sql("schema_docs_fix23.sql").replace("references public.delegations(id)", "references public.delegations(id)"));
  await db.exec(`insert into public.profiles values ('${U.admin}','admin'), ('${U.a1}','agent'), ('${U.a2}','agent');
    alter table public.delegations enable row level security; create policy own on public.delegations for all to authenticated using (agent_id = public.current_agent_id() or public.is_admin()) with check (agent_id = public.current_agent_id() or public.is_admin()); grant all on public.delegations to authenticated;`);
  for (let i = 0; i < 2; i++) { await db.exec(sql("schema_requests_fix31.sql")); await db.exec(sql("schema_inline_fix30.sql")); await db.exec(sql("schema_ai_fix33.sql")); } // safe to re-run
  await db.exec(`select public.set_worker_secret('${KEY}')`);
});

const begin = (who, conv, text, direct = false, mod = "interactive", key = KEY) => q(who, "select public.ai_begin($1,$2,$3,$4,$5) as r", [key, conv, text, direct, mod]);
const usage = (who, p) => one(who, "select public.ai_log_usage($1,$2)", [KEY, JSON.stringify({ module: "interactive", provider: "anthropic", model: "claude-haiku-5-5", ok: true, in: 1000, out: 200, ms: 900, ...p })]);

let c1;
test("a question: login and secret are both needed; history comes back; titles are short", async () => {
  assert.match((await begin("a1", null, "Hi", false, "interactive", "x".repeat(40))).error, /NOT_ALLOWED/);
  assert.match((await begin("", null, "Hi")).error, /permission denied/);
  assert.match((await begin("a1", null, " ")).error, /BAD_TEXT/); assert.match((await begin("a1", null, "x".repeat(6001))).error, /BAD_TEXT/);
  const r = (await begin("a1", null, "Find accommodation for 20 delegates"))[0].r; c1 = r.conversation; assert.equal(r.role, "agent"); assert.deepEqual(r.history, []); assert.ok("planner" in r.modules && !("copilot" in r.modules) && !("buyback" in r.modules));
  await one("a1", "select public.ai_finish($1,$2,'What are your dates?')", [KEY, c1]);
  assert.deepEqual((await begin("a1", c1, "18 to 23 January"))[0].r.history.map((m) => m.content), ["Find accommodation for 20 delegates", "What are your dates?"]);
});
test("conversations are private: another agent and the admin see nothing and cannot write", async () => {
  for (const w of ["a2", "admin"]) { assert.equal((await q(w, "select * from public.ai_conversations")).length, 0); assert.equal((await q(w, "select * from public.ai_messages")).length, 0); assert.match((await begin(w, c1, "x")).error, /NOT_FOUND/); assert.match((await q(w, "select public.ai_finish($1,$2,'x')", [KEY, c1])).error, /NOT_ALLOWED/); await q(w, "delete from public.ai_conversations"); }
  assert.equal((await q("a1", "select * from public.ai_messages")).length, 3); assert.match((await q("a1", "insert into public.ai_messages (conversation_id, role, content) values ($1,'assistant','fake')", [c1])).error, /permission denied/);
  assert.match((await q("a1", "select * from public.ai_conversation_list()")).error, /NOT_ALLOWED/);
  const l = await q("admin", "select * from public.ai_conversation_list()"); assert.equal(l[0].name, "One"); assert.ok(!JSON.stringify(l).includes("accommodation"));
});
test("switches and limits", async () => {
  const mod = (k, on, roles = "{admin,agent}") => q("admin", "select public.ai_save_module($1,$2,$3)", [k, on, roles]);
  await mod("interactive", false); assert.match((await begin("a1", null, "x")).error, /MODULE_OFF/); assert.ok((await begin("a1", null, "x", true))[0].r); await mod("interactive", true);
  await mod("assistant", false); assert.match((await begin("a1", null, "x", true)).error, /MODULE_OFF/); assert.equal((await one("a1", "select public.ai_state() as r")).r.on, false); await mod("assistant", true);
  await mod("chat", true, "{admin}"); assert.match((await begin("a1", null, "x")).error, /MODULE_OFF/); await mod("chat", true);
  assert.match((await mod("buyback", true)).error, /NOT_AVAILABLE/); assert.match((await mod("copilot", true)).error, /ADMIN_ONLY/); assert.match((await q("a1", "select public.ai_save_module('chat',true,'{agent}')")).error, /NOT_ALLOWED/);
  await one("admin", "select public.ai_save_user_limit($1, 1)", [U.a1]); assert.match((await begin("a1", null, "x")).error, /LIMIT_DAY/); await one("admin", "select public.ai_save_user_limit($1, null)", [U.a1]);
  await one("admin", "select public.ai_save_settings('{\"user_hour\": 2}')"); assert.match((await begin("a1", null, "x")).error, /LIMIT_HOUR/); await one("admin", "select public.ai_save_settings('{\"user_hour\": 40}')");
  for (const bad of ['{"max_tokens": -5}', '{"max_tokens": "1; drop table x"}', '{"primary": "evil"}', '{"models": {"anthropic": "a b"}}']) assert.match((await q("admin", "select public.ai_save_settings($1)", [bad])).error, /BAD_VALUE/);
  assert.match((await q("a1", "select public.ai_save_settings('{}')")).error, /NOT_ALLOWED/); assert.equal((await q("a1", "select * from public.ai_settings")).length, 0);
  assert.ok((await one(null, "select count(*)::int as n from public.audit_logs where action like 'ai_config.%'")).n >= 8);
});
test("usage, cost and budget", async () => {
  await usage("a1", { conversation: c1 }); const u = await one(null, "select * from public.ai_usage"); assert.equal(Number(u.cost_usd), 0.0002); assert.equal(u.mode, "interactive"); assert.equal(u.user_id, U.a1);
  await one("", "select public.worker_ai_log($1,$2)", [KEY, JSON.stringify({ module: "vendor_email", provider: "openai", model: "unknown", ok: false, ms: 5, error: "Timeout" })]);
  const o = (await one("admin", "select public.ai_overview(7) as r")).r; assert.equal(o.usage.calls, 2); assert.equal(o.usage.interactive, 1); assert.equal(o.usage.failed, 1); assert.equal(o.days.length, 7); assert.equal(o.days[6].tokens, 1200); assert.equal(o.users[0].name, "One"); assert.match((await q("a1", "select public.ai_overview(7)")).error, /NOT_ALLOWED/);
  await one("admin", "select public.ai_save_settings('{\"day_tokens\": 1000}')"); assert.match((await begin("a1", null, "x")).error, /LIMIT_BUDGET/); assert.ok((await begin("a1", null, "x", true))[0].r); assert.deepEqual((await one("", "select public.worker_ai_config($1) as r", [KEY])).r.modules, {}); await one("admin", "select public.ai_save_settings('{\"day_tokens\": 3000000}')");
});
test("an action is confirmed once, by its owner, in time and unchanged", async () => {
  const prop = () => one("a1", "select public.ai_propose($1,$2,'submit_booking_request','Ask for Haus 1','{\"x\":1}','[]') as id", [KEY, c1]).then((r) => r.id), take = (w, id) => q(w, "select public.ai_take_approval($1,$2) as r", [KEY, id]);
  const a = await prop(); for (const w of ["a2", "admin"]) assert.match((await take(w, a)).error, /NOT_ALLOWED/); assert.match((await q("a1", "select public.ai_take_approval('x',$1)", [a])).error, /NOT_ALLOWED/);
  assert.match((await q("a1", "update public.ai_approvals set args='{}'")).error, /permission denied/); assert.deepEqual((await take("a1", a))[0].r.args, { x: 1 }); assert.match((await take("a1", a)).error, /NOT_OPEN/); await one("a1", "select public.ai_done_approval($1,$2,true,'BR-1')", [KEY, a]); assert.equal((await one(null, "select status from public.ai_approvals where id=$1", [a])).status, "executed");
  const b = await prop(), c = await prop(); assert.match((await take("a1", b)).error, /NOT_OPEN/); await db.exec("update public.ai_approvals set expires_at = now() - interval '1 second' where status='pending'"); assert.equal((await take("a1", c))[0].r.expired, true);
  const d = await prop(); await one("a1", "select public.ai_reject($1)", [d]); assert.match((await take("a1", d)).error, /NOT_OPEN/);
});
test("an agent cannot approve an own proposal through the API; normal edits still work", async () => {
  assert.match((await q("a1", "update public.delegations set proposal_status='approved' where id=$1", [D(3)])).error, /NOT_ALLOWED/); assert.ok(!(await q("a1", "update public.delegations set name='D3 new' where id=$1", [D(3)])).error);
  const n = await one("a1", "insert into public.delegations (agent_id,name,proposal_status) values ($1,'X','approved') returning proposal_status", [A.a1]); assert.equal(n.proposal_status, "none"); assert.ok(!(await q("admin", "update public.delegations set proposal_status='pending', proposal_sent_at=now() where id=$1", [D(3)])).error);
});
test("events: proposal and issued contract reach the worker with facts, without client data; the review is stored", async () => {
  await db.exec(`delete from public.system_events; update public.delegations set client_name='Secret Client', client_contact='s@x.y', total_guests=9 where id='${D(1)}'; update public.delegations set proposal_status='pending' where id='${D(1)}'; insert into public.delegation_docs (delegation_id,data,status) values ('${D(1)}','{"stayFrom":"2027-01-16"}','issued');`);
  const ev = (await one("", "select public.worker_claim($1) as r", [KEY])).r; assert.deepEqual(ev.map((e) => e.type), ["proposal.submitted", "contract.issued"]); assert.equal(ev[0].proposal.items.length, 6); assert.equal(ev[0].proposal.items[0].free, true); assert.ok(!JSON.stringify(ev).includes("Secret")); assert.equal(ev[1].contract.stayFrom, "2027-01-16");
  await one("", "select public.worker_save_review($1,'proposal',$2,'D1','[{\"ok\":false,\"text\":\"x\"}]','S',false)", [KEY, D(1)]); const r = await q("admin", "select * from public.ai_reviews"); assert.equal(r[0].status, "open"); assert.equal((await q("a1", "select * from public.ai_reviews")).length, 0);
  await one("admin", "select public.ai_review_done($1)", [r[0].id]); assert.match((await q("a1", "select public.ai_review_done($1)", [r[0].id])).error, /NOT_ALLOWED/);
});
test("monitor: told once, closed when solved, comes back, dismissed stays quiet; each person sees the own ones", async () => {
  await db.exec("update public.delegations set proposal_status='none' where proposal_status='pending'; insert into public.property_images select id,'x' from public.properties; update public.properties set numeric_price=1 where numeric_price=0; delete from public.notifications;");
  const id = (await req("a1", P(2)).then(async (r) => (r.error ? (await one(null, `update public.delegations set proposal_status='approved' where id='${D(1)}' returning id`), await req("a1", P(2))) : r)))[0].r.id;
  const mon = async () => (await one(null, "select public.ai_monitor() as n")).n, open = (w) => q(w, "select kind, title from public.ai_alerts where status='open'");
  await db.exec("update public.system_events set status='done'"); assert.equal(await mon(), 0);
  await db.exec(`update public.booking_requests set status='offered', price_minor=100, offer_expires_at=now()+interval '3 hours' where id='${id}'`); assert.equal(await mon(), 1); assert.equal(await mon(), 0);
  assert.deepEqual((await open("a1")).map((x) => x.kind), ["offer_soon"]); assert.equal((await open("a2")).length, 0); assert.equal((await open("admin")).length, 0); assert.equal((await one("a1", "select public.ai_state() as r")).r.alerts.length, 1); assert.equal((await one(null, "select count(*)::int as n from public.notifications where title like 'Offer ends%'")).n, 1);
  const al = await one(null, "select id from public.ai_alerts where kind='offer_soon'"); await one("a2", "select public.ai_dismiss_alert($1)", [al.id]); assert.equal((await open("a1")).length, 1); await one("a1", "select public.ai_dismiss_alert($1)", [al.id]); assert.equal(await mon(), 0); assert.equal((await open("a1")).length, 0);
  await db.exec(`update public.booking_requests set status='review', review_reason='why', updated_at=now()-interval '3 hours' where id='${id}'`); assert.equal(await mon(), 1); assert.deepEqual((await open("admin")).map((x) => x.kind), ["review_waiting"]);
  await db.exec(`update public.booking_requests set status='cancelled' where id='${id}'`); assert.equal(await mon(), 0); assert.equal((await open("admin")).length, 0);
  await db.exec("update public.ai_conversations set updated_at = now() - interval '200 days'"); await mon(); assert.equal((await q(null, "select * from public.ai_conversations")).length, 0);
});
