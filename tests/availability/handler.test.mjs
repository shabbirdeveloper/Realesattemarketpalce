import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import { SMTPServer } from "smtp-server";
import { handleAvailabilityRequest, MESSAGES } from "../../server/availability/handler.js";
import { buildAvailabilityEmail, cleanLine, isEmail } from "../../server/availability/email.js";

const PID = "8d6a2c1e-3b4f-4a5d-9e8f-112233445566";
const UID = "11111111-2222-4333-8444-555555555555";
const TOKEN = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.sigsigsigsig";
const ENV = {
  GMAIL_USER: "office.rebook@gmail.com", GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
  VENDOR_EMAIL: "vendor.test@gmail.com", EMAIL_SENDER_NAME: "Rebook Team",
  VITE_SUPABASE_URL: "https://fdbpcguuuyszfsydgdhx.supabase.co", VITE_SUPABASE_ANON_KEY: "sb_publishable_x",
};

/* fake Supabase: records calls, returns what the test asks for */
function fakeSb(opts = {}) {
  const calls = { rpc: [], from: [] };
  const property = "property" in opts ? opts.property : { id: PID, title: "Davos Luxury Apartment", bedrooms: 3, bathrooms: 2, archived_at: null, visible_agents: true, vendor_code: "EW-1" };
  const sb = {
    calls,
    auth: { getUser: async (t) => (opts.badUser ? { data: null, error: { message: "bad jwt" } } : { data: { user: { id: UID } }, error: null }) },
    from(table) {
      calls.from.push(table);
      const q = { _f: [], select() { return q; }, eq(c, v) { q._f.push([c, v]); return q; },
        maybeSingle: async () => table === "profiles" ? { data: { role: opts.role || "agent" }, error: null } : { data: property, error: null } };
      return q;
    },
    rpc: async (fn, args) => {
      calls.rpc.push([fn, args]);
      if (fn === "begin_availability_request") return opts.beginError ? { data: null, error: { message: opts.beginError } } : { data: { id: "req-1", title: property?.title }, error: null };
      return { data: null, error: null };
    },
  };
  return sb;
}

/* real local SMTP server, so the real Nodemailer message is checked */
async function smtp({ rejectAuth = false } = {}) {
  const got = [];
  const server = new SMTPServer({
    secure: false, authOptional: false, disabledCommands: ["STARTTLS"], allowInsecureAuth: true, logger: false,
    onAuth(auth, session, cb) { if (rejectAuth) { const e = new Error("Username and Password not accepted"); e.responseCode = 535; return cb(e); } cb(null, { user: auth.username }); },
    onData(stream, session, cb) { let raw = ""; stream.on("data", (c) => (raw += c)); stream.on("end", () => { got.push({ raw, from: session.envelope.mailFrom.address, to: session.envelope.rcptTo.map((r) => r.address) }); cb(null, "250 OK queued"); }); },
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.server.address().port;
  const createTransport = (cfg) => nodemailer.createTransport({ host: "127.0.0.1", port, secure: false, ignoreTLS: true, auth: { user: cfg.gmailUser, pass: cfg.appPassword }, disableFileAccess: true, disableUrlAccess: true });
  return { got, createTransport, close: () => new Promise((r) => server.close(r)) };
}

const req = (over = {}) => ({ method: "POST", ip: "1.2.3." + Math.floor(Math.random() * 250), body: { propertyId: PID }, ...over, headers: { "content-type": "application/json", authorization: `Bearer ${TOKEN}`, host: "rebooksp.vercel.app", origin: "https://rebooksp.vercel.app", ...(over.headers || {}) } });
const quiet = { error() {}, info() {} };

test("success: plain-text Gmail-style message with correct subject, body, sender and recipient", async () => {
  const s = await smtp(); const sb = fakeSb();
  const r = await handleAvailabilityRequest(req(), { env: ENV, createSupabase: () => sb, createTransport: s.createTransport, log: quiet });
  await s.close();
  assert.equal(r.status, 200); assert.equal(r.body.message, MESSAGES.sent);
  assert.equal(s.got.length, 1);
  const m = s.got[0];
  assert.equal(m.from, "office.rebook@gmail.com"); assert.deepEqual(m.to, ["vendor.test@gmail.com"]);
  const [head, ...rest] = m.raw.split(/\r\n\r\n/); const bodyTxt = rest.join("\r\n\r\n");
  // subject has "ü" → encoded word; decode it
  const subj = (head.match(/^Subject: (.+(?:\r?\n[ \t].+)*)/m) || [])[1].replace(/\r?\n[ \t]/g, "")
    .replace(/=\?utf-8\?([QB])\?(.*?)\?=\s*/gi, (_, e, t) => e.toUpperCase() === "B" ? Buffer.from(t, "base64").toString("utf8")
      : Buffer.from(t.replace(/_/g, " ").replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), "latin1").toString("utf8"));
  assert.equal(subj, "Verfügbarkeit: Davos Luxury Apartment, 3 Schlafzimmer, 2 Badezimmer");
  assert.match(head, /^From: Rebook Team <office\.rebook@gmail\.com>$/m);
  assert.match(head, /^To: vendor\.test@gmail\.com$/m);
  assert.match(head, /^Content-Type: text\/plain; charset=utf-8$/mi);
  assert.doesNotMatch(head, /X-Mailer|multipart|text\/html|List-Unsubscribe/i);
  assert.doesNotMatch(m.raw, /https?:|www\.|rebooksp|vercel|<img|<a /i);
  const plain = bodyTxt.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const de = Buffer.from(plain, "latin1").toString("utf8");
  assert.match(de, /^Sehr geehrte Damen und Herren/);
  assert.match(de, /Objekt: Davos Luxury Apartment\r?\nSchlafzimmer: 3\r?\nBadezimmer: 2/);
  assert.match(de, /Freundliche Grüsse\r?\nRebook Team/);
  assert.doesNotMatch(de, /Dear Ladies|Best regards/); // German only
  const fin = sb.calls.rpc.find(([f]) => f === "finish_availability_request")[1];
  assert.equal(fin.p_ok, true); assert.equal(fin.p_recipient, "vendor.test@gmail.com"); assert.match(fin.p_message_id, /^<.+@.+>$/);
  console.log("---- raw message received by the test SMTP server ----\n" + m.raw);
});

test("invalid property id → 400, nothing sent", async () => {
  let sent = 0;
  for (const bad of ["123", "' or 1=1 --", PID + "x", null, { $ne: 1 }]) {
    const r = await handleAvailabilityRequest(req({ body: { propertyId: bad } }), { env: ENV, createSupabase: () => fakeSb(), createTransport: () => ({ sendMail: async () => { sent++; } }), log: quiet });
    assert.equal(r.status, 400);
  }
  assert.equal(sent, 0);
});

test("unknown / archived property → 404", async () => {
  for (const property of [null, { id: PID, title: "X", bedrooms: 1, bathrooms: 1, archived_at: "2026-01-01" }]) {
    const r = await handleAvailabilityRequest(req(), { env: ENV, createSupabase: () => fakeSb({ property }), createTransport: () => ({}), log: quiet });
    assert.equal(r.status, 404);
  }
});

test("duplicate and rate limit (from the database) → 409 / 429, nothing sent", async () => {
  let sent = 0; const tr = () => ({ sendMail: async () => { sent++; return { accepted: ["x"] }; } });
  const d = await handleAvailabilityRequest(req(), { env: ENV, createSupabase: () => fakeSb({ beginError: "DUPLICATE" }), createTransport: tr, log: quiet });
  const l = await handleAvailabilityRequest(req(), { env: ENV, createSupabase: () => fakeSb({ beginError: "RATE_LIMITED" }), createTransport: tr, log: quiet });
  const n = await handleAvailabilityRequest(req(), { env: ENV, createSupabase: () => fakeSb({ beginError: "NOT_ALLOWED" }), createTransport: tr, log: quiet });
  assert.deepEqual([d.status, l.status, n.status], [409, 429, 403]); assert.equal(sent, 0);
});

test("SMTP authentication failure → 502 with the generic message, reason only in the log", async () => {
  const s = await smtp({ rejectAuth: true }); const sb = fakeSb();
  const r = await handleAvailabilityRequest(req(), { env: ENV, createSupabase: () => sb, createTransport: s.createTransport, log: quiet });
  await s.close();
  assert.equal(r.status, 502); assert.equal(r.body.error, MESSAGES.failed);
  assert.doesNotMatch(JSON.stringify(r.body), /535|password|EAUTH/i);
  const fin = sb.calls.rpc.find(([f]) => f === "finish_availability_request")[1];
  assert.equal(fin.p_ok, false); assert.match(fin.p_reason, /EAUTH/); assert.doesNotMatch(fin.p_reason, /abcd|efgh/);
  assert.equal(r.body.detail, undefined); // agents never see the technical reason
});

test("admin sees the technical reason of a failed send (no password in it); quoted env values work", async () => {
  const s = await smtp({ rejectAuth: true });
  const env = { ...ENV, GMAIL_USER: '"Office.Rebook@gmail.com"', GMAIL_APP_PASSWORD: "'abcd efgh ijkl mnop'", VENDOR_EMAIL: '"vendor.test@gmail.com"' };
  const r = await handleAvailabilityRequest(req(), { env, createSupabase: () => fakeSb({ role: "admin" }), createTransport: s.createTransport, log: quiet });
  await s.close();
  assert.equal(r.status, 502); assert.equal(r.body.error, MESSAGES.failed);
  assert.match(r.body.detail, /EAUTH 535/); assert.doesNotMatch(r.body.detail, /abcd|efgh/);
});

test("missing config / no token / bad token / wrong method / other site / not JSON", async () => {
  const deps = { env: ENV, createSupabase: () => fakeSb(), createTransport: () => ({}), log: quiet };
  assert.equal((await handleAvailabilityRequest(req(), { ...deps, env: { ...ENV, GMAIL_APP_PASSWORD: "" } })).status, 503);
  assert.equal((await handleAvailabilityRequest(req({ headers: { authorization: "" } }), deps)).status, 401);
  assert.equal((await handleAvailabilityRequest(req(), { ...deps, createSupabase: () => fakeSb({ badUser: true }) })).status, 401);
  assert.equal((await handleAvailabilityRequest(req({ method: "GET" }), deps)).status, 405);
  assert.equal((await handleAvailabilityRequest(req({ headers: { origin: "https://evil.example" } }), deps)).status, 403);
  assert.equal((await handleAvailabilityRequest(req({ headers: { "content-type": "text/plain" } }), deps)).status, 415);
});

test("browser cannot choose the recipient or the text", async () => {
  const s = await smtp(); const sb = fakeSb();
  const r = await handleAvailabilityRequest(req({ body: { propertyId: PID, to: "attacker@evil.com", recipient: "attacker@evil.com", subject: "x", text: "http://evil" } }), { env: ENV, createSupabase: () => sb, createTransport: s.createTransport, log: quiet });
  await s.close();
  assert.equal(r.status, 200); assert.deepEqual(s.got[0].to, ["vendor.test@gmail.com"]); assert.doesNotMatch(s.got[0].raw, /evil/);
});

test("header injection and links in a property name are neutralised", () => {
  const e = buildAvailabilityEmail({ title: "Nice Flat\r\nBcc: victim@x.com https://evil.com", bedrooms: 1, bathrooms: 1 }, "Team\nBcc: y@z.com");
  assert.doesNotMatch(e.subject, /[\r\n]/); assert.doesNotMatch(e.subject, /https?:/);
  assert.equal(e.subject, "Verfügbarkeit: Nice Flat Bcc: victim@x.com, 1 Schlafzimmer, 1 Badezimmer");
  assert.equal(cleanLine("a\u0000b\u2028c"), "a b c");
  assert.equal(isEmail("a@b.com\r\nBcc: x@y.com"), false); assert.equal(isEmail("Name <a@b.com>"), false);
});

test("double click: only one e-mail when the database says the first is still pending", async () => {
  // the database (advisory lock + 'pending' check) refuses the second call → simulate that
  let n = 0; const s = await smtp();
  const sbFor = () => fakeSb({ beginError: n++ === 0 ? undefined : "DUPLICATE" });
  const [a, b] = await Promise.all([1, 2].map(() => handleAvailabilityRequest(req(), { env: ENV, createSupabase: sbFor, createTransport: s.createTransport, log: quiet })));
  await s.close();
  assert.deepEqual([a.status, b.status].sort(), [200, 409]); assert.equal(s.got.length, 1);
});
