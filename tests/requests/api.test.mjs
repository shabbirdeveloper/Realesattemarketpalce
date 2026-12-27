import test from "node:test";
import assert from "node:assert/strict";
import handler from "../../api/worker.js";
const S = "w".repeat(40);
const call = async (o) => { const r = { h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } }; await handler({ method: "POST", headers: {}, ...o }, r); return r; };
test("/api/worker: closed without a secret, with a wrong method and without a login; answers contain no details", async () => {
  delete process.env.WORKER_SECRET; assert.equal((await call({})).code, 503);
  Object.assign(process.env, { WORKER_SECRET: S, SUPABASE_URL: "http://127.0.0.1:1", SUPABASE_ANON_KEY: "k" });
  assert.equal((await call({ method: "GET" })).code, 405); assert.equal((await call({})).code, 401);
  assert.equal((await call({ headers: { authorization: "Bearer wrong" } })).code, 401);
  const e = console.error; let log = ""; console.error = (...a) => { log += a.join(" "); };
  const r = await call({ headers: { authorization: `Bearer ${S}` } }); console.error = e; // database not reachable
  assert.equal(r.code, 500); assert.deepEqual(r.body, { ok: false }); assert.ok(!log.includes(S)); assert.equal(r.h["Cache-Control"], "no-store");
});
