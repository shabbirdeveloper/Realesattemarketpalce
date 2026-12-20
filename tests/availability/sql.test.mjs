import test from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
const U_AGENT = "11111111-1111-4111-8111-111111111111", U_VENDOR = "22222222-2222-4222-8222-222222222222", U_CUST = "33333333-3333-4333-8333-333333333333";
const P1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1", P2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2", P_ARCH = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9";
const as = (uid) => db.exec(`select set_config('app.uid', '${uid}', false)`);
const call = async (sql) => { try { return { rows: (await db.query(sql)).rows }; } catch (e) { return { error: e.message }; } };

test.before(async () => {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    create table public.profiles (id uuid primary key, role text);
    create table public.agents (user_id uuid, approved boolean, suspended_at timestamptz);
    create table public.properties (id uuid primary key, title text, archived_at timestamptz);
    create function public.is_admin() returns boolean language sql stable as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;
    create function public.is_active_agent() returns boolean language sql stable as $$ select exists (select 1 from public.agents where user_id = auth.uid() and approved and suspended_at is null) $$;
    insert into auth.users values ('${U_AGENT}'), ('${U_VENDOR}'), ('${U_CUST}');
    insert into public.profiles values ('${U_AGENT}', 'agent'), ('${U_VENDOR}', 'vendor'), ('${U_CUST}', 'customer');
    insert into public.agents values ('${U_AGENT}', true, null);
    insert into public.properties values ('${P1}', 'Davos Luxury Apartment', null), ('${P2}', 'Chalet Two', null), ('${P_ARCH}', 'Old', now());
  `);
  await db.exec(fs.readFileSync(new URL("../../supabase/schema_availability_fix26.sql", import.meta.url), "utf8"));
});

test("approved agent: request starts, finishes as sent", async () => {
  await as(U_AGENT);
  const b = await call(`select public.begin_availability_request('${P1}') as r`);
  assert.ok(!b.error, b.error); const id = b.rows[0].r.id; assert.equal(b.rows[0].r.title, "Davos Luxury Apartment");
  await call(`select public.finish_availability_request('${id}', true, 'vendor@x.com', '<m1@gmail.com>', null)`);
  const row = (await call(`select * from public.availability_requests where id = '${id}'`)).rows[0];
  assert.equal(row.status, "sent"); assert.equal(row.smtp_message_id, "<m1@gmail.com>"); assert.equal(row.requester_role, "agent"); assert.equal(row.recipient_email, "vendor@x.com");
});

test("same property again within 24 h → DUPLICATE", async () => {
  await as(U_AGENT);
  assert.match((await call(`select public.begin_availability_request('${P1}')`)).error || "", /DUPLICATE/);
});

test("a finished row cannot be changed again; another user cannot finish it", async () => {
  await as(U_AGENT);
  const id = (await call(`select id from public.availability_requests where property_id = '${P1}'`)).rows[0].id;
  await call(`select public.finish_availability_request('${id}', false, 'x', null, 'tamper')`);
  assert.equal((await call(`select status from public.availability_requests where id='${id}'`)).rows[0].status, "sent");
  await as(U_CUST);
  const b = await call(`select public.begin_availability_request('${P2}') as r`); const id2 = b.rows[0].r.id;
  await as(U_AGENT);
  await call(`select public.finish_availability_request('${id2}', true, 'x', 'fake', null)`);
  assert.equal((await call(`select status from public.availability_requests where id='${id2}'`)).rows[0].status, "pending");
});

test("failed send can be retried (not a duplicate)", async () => {
  await as(U_AGENT);
  const id = (await call(`select public.begin_availability_request('${P2}') as r`)).rows[0].r.id;
  await call(`select public.finish_availability_request('${id}', false, 'v@x.com', null, 'EAUTH 535')`);
  const again = await call(`select public.begin_availability_request('${P2}') as r`);
  assert.ok(!again.error, again.error);
});

test("vendor role → NOT_ALLOWED; archived / unknown property → NOT_FOUND; no user → NOT_ALLOWED", async () => {
  await as(U_VENDOR); assert.match((await call(`select public.begin_availability_request('${P1}')`)).error, /NOT_ALLOWED/);
  await as(U_AGENT); assert.match((await call(`select public.begin_availability_request('${P_ARCH}')`)).error, /NOT_FOUND/);
  assert.match((await call(`select public.begin_availability_request('aaaaaaaa-aaaa-4aaa-8aaa-000000000000')`)).error, /NOT_FOUND/);
  await as(""); assert.match((await call(`select public.begin_availability_request('${P1}')`)).error, /NOT_ALLOWED/);
});

test("rate limit: more than 5 in 10 minutes → RATE_LIMITED", async () => {
  await as(U_CUST);
  const ids = [];
  for (let i = 0; i < 6; i++) await db.query(`insert into public.properties values ('bbbbbbbb-bbbb-4bbb-8bbb-00000000000${i}', 'P${i}', null)`);
  const res = [];
  for (let i = 0; i < 6; i++) res.push(await call(`select public.begin_availability_request('bbbbbbbb-bbbb-4bbb-8bbb-00000000000${i}')`));
  // the customer already has 1 row (Chalet Two) → requests 1..4 pass, 5th and 6th are refused
  assert.equal(res.filter((r) => !r.error).length, 4);
  assert.match(res[5].error, /RATE_LIMITED/);
});

test("failed tries (wrong Gmail password) do not use up the 5-per-10-minutes limit", async () => {
  const U = "44444444-4444-4444-8444-444444444444";
  await db.exec(`insert into auth.users values ('${U}'); insert into public.profiles values ('${U}', 'agent'); insert into public.agents values ('${U}', true, null);`);
  await as(U);
  for (let i = 0; i < 8; i++) {
    const b = await call(`select public.begin_availability_request('${P1}') as r`);
    assert.ok(!b.error, `try ${i + 1}: ${b.error}`);
    await call(`select public.finish_availability_request('${b.rows[0].r.id}', false, 'v@x.com', null, 'EAUTH 535')`);
  }
});

test("users get no direct insert/update rights on the log", async () => {
  const g = (await call(`select privilege_type from information_schema.role_table_grants where table_name='availability_requests' and grantee='authenticated'`)).rows.map((r) => r.privilege_type);
  assert.deepEqual(g, ["SELECT"]);
});
