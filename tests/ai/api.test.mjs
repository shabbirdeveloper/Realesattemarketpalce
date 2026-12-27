import test from "node:test";
import assert from "node:assert/strict";
import chat from "../../api/ai/chat.js";
import extract from "../../api/ai/extract.js";
const S = "w".repeat(40), H = { "content-type": "application/json", host: "x.app" };
const call = async (f, o) => { const r = { h: {}, setHeader(k, v) { this.h[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; }, on() {} }; await f({ method: "POST", headers: H, body: {}, ...o }, r); return r; };
test("AI functions: closed without setup, other sites, wrong method or without a login; no details in the answer", async () => {
  for (const f of [chat, extract]) {
    delete process.env.WORKER_SECRET; assert.equal((await call(f, {})).code, 503); Object.assign(process.env, { WORKER_SECRET: S, SUPABASE_URL: "http://127.0.0.1:1", SUPABASE_ANON_KEY: "k", ANTHROPIC_API_KEY: "sk-secret" });
    assert.equal((await call(f, { method: "GET" })).code, 405); assert.equal((await call(f, { headers: { host: "x.app" } })).code, 415); assert.equal((await call(f, { headers: { ...H, origin: "https://evil.com" } })).code, 403); assert.equal((await call(f, {})).code, 401);
    const e = console.error; console.error = () => {}; const r = await call(f, { headers: { ...H, origin: "https://x.app", authorization: `Bearer ${"t".repeat(30)}` } }); console.error = e; assert.equal(r.code, 401); assert.ok(!JSON.stringify(r.body).includes("secret")); assert.equal(r.h["Cache-Control"], "no-store");
  }
});
