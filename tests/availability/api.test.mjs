import test from "node:test";
import assert from "node:assert/strict";
import handler from "../../api/availability-request.js";
const res = () => { const r = { headers: {}, setHeader(k, v) { r.headers[k] = v; }, status(c) { r.code = c; return r; }, json(b) { r.body = b; return r; } }; return r; };
test("Vercel function: no credentials configured → 503 generic, no-store", async () => {
  for (const k of ["GMAIL_USER", "GMAIL_APP_PASSWORD", "VENDOR_EMAIL", "EMAIL_SENDER_NAME"]) delete process.env[k];
  const r = res();
  await handler({ method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + "x".repeat(40), host: "a.b" }, body: { propertyId: "8d6a2c1e-3b4f-4a5d-9e8f-112233445566" }, socket: {} }, r);
  assert.equal(r.code, 503); assert.equal(r.body.error, "Unable to send your request. Please try again."); assert.equal(r.headers["Cache-Control"], "no-store");
});
test("Vercel function: GET → 405", async () => { const r = res(); await handler({ method: "GET", headers: {}, socket: {} }, r); assert.equal(r.code, 405); });
