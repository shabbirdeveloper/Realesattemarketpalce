import test from "node:test";
import assert from "node:assert/strict";
import { runWorker } from "../../server/requests/worker.js";
import { matchReply, readInbox } from "../../server/requests/inbox.js";
import { newText, redact, tidy, byRules, readVendorReply } from "../../server/ai/vendorReply.js";
import { aiConfig, askAI } from "../../server/ai/provider.js";
import { buildAvailabilityEmail } from "../../server/availability/email.js";

const ENV = { GMAIL_USER: "office@gmail.com", GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop", EMAIL_SENDER_NAME: "Rebook", VENDOR_EMAIL: "vendor@x.ch", SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "k", WORKER_SECRET: "s".repeat(40) };
const quiet = { error() {}, warn() {}, info() {} };
const REQ = { id: "aaaaaaaa-0000-4000-8000-000000000001", status: "pending", check_in: "2027-01-16", check_out: "2027-01-23" }, PROP = { title: "Haus Süd", bedrooms: 3, bathrooms: 2 };
const world = (events, extra = {}) => {
  const calls = [], sent = [];
  const rpc = async (name, args) => { calls.push([name, args]); assert.equal(args.p_key, ENV.WORKER_SECRET); return { data: name === "worker_claim" ? events : name === "worker_open_mail" ? extra.open || [] : name === "worker_mail_received" ? true : name === "worker_apply_reply" ? "offered" : null, error: extra.err?.[name] || null }; };
  return { calls, sent, deps: { env: { ...ENV, ...extra.env }, rpc, log: quiet, createTransport: () => ({ sendMail: async (m) => { if (extra.smtp) throw extra.smtp; sent.push(m); return { accepted: [m.to], messageId: m.messageId }; } }), createImap: extra.createImap, parseMail: extra.parseMail, fetch: extra.fetch } };
};
const got = (w, n) => w.calls.filter((c) => c[0] === n).map((c) => c[1]);

test("request → one German plain-text mail with the asked dates; recorded with a fixed message id", async () => {
  const w = world([{ id: "e1", type: "booking.request.created", request: REQ, property: PROP, mailed: false }]);
  assert.deepEqual(await runWorker(w.deps), { mails: 1, replies: 0, done: 1, failed: 0 });
  const m = w.sent[0]; assert.equal(m.to, "vendor@x.ch"); assert.equal(m.subject, "Verfügbarkeit: Haus Süd, 3 Schlafzimmer, 2 Badezimmer"); assert.match(m.text, /Gewünschter Zeitraum: 16\.01\.2027 bis 23\.01\.2027/); assert.ok(!m.html && !/http|www/.test(m.text));
  assert.equal(got(w, "worker_mail_sent")[0].p_message_id, `<rebook-${REQ.id}@gmail.com>`); assert.equal(got(w, "worker_done")[0].p_ok, true);
});
test("already mailed or already closed → no second mail", async () => {
  const w = world([{ id: "e1", type: "booking.request.created", request: REQ, property: PROP, mailed: true }, { id: "e2", type: "booking.request.created", request: { ...REQ, status: "cancelled" }, property: PROP }]);
  await runWorker(w.deps); assert.equal(w.sent.length, 0); assert.equal(got(w, "worker_done").every((x) => x.p_ok), true);
});
test("mail server down → event is given back with a reason, without secrets", async () => {
  const w = world([{ id: "e1", type: "booking.request.created", request: REQ, property: PROP }], { smtp: Object.assign(new Error("bad pass abcdefghijklmnop"), { code: "EAUTH", responseCode: 535 }) });
  assert.equal((await runWorker(w.deps)).failed, 1); const d = got(w, "worker_done")[0]; assert.equal(d.p_ok, false); assert.equal(d.p_note, "Mail not sent: EAUTH 535");
  const n = world([{ id: "e1", type: "booking.request.created", request: REQ, property: PROP }], { env: { GMAIL_APP_PASSWORD: "" } }); await runWorker(n.deps); assert.match(got(n, "worker_done")[0].p_note, /GMAIL_APP_PASSWORD/);
});

const OPEN = [{ request: "r1", message_id: "<rebook-1@gmail.com>", subject: "Verfügbarkeit: Haus Süd, 3 Schlafzimmer, 2 Badezimmer", to: "vendor@x.ch", sent: "2026-12-27T10:00:00Z" }, { request: "r2", message_id: "<rebook-2@gmail.com>", subject: "Verfügbarkeit: Haus Nord, 1 Schlafzimmer, 1 Badezimmer", to: "vendor@x.ch", sent: "2026-12-27T10:00:00Z" }];
test("a reply finds its request: by reference, else by subject and sender, never by guess", () => {
  const base = { from: "vendor@x.ch", date: "2026-12-27T12:00:00Z", subject: "AW: x" };
  assert.equal(matchReply({ ...base, inReplyTo: "<rebook-2@gmail.com>" }, OPEN), "r2");
  assert.equal(matchReply({ ...base, references: "<a@b> <rebook-1@gmail.com>" }, OPEN), "r1");
  assert.equal(matchReply({ ...base, subject: "AW: Verfügbarkeit: Haus Süd, 3 Schlafzimmer, 2 Badezimmer" }, OPEN), "r1");
  assert.equal(matchReply({ ...base, from: "other@x.ch", subject: "Re: Verfügbarkeit: Haus Süd, 3 Schlafzimmer, 2 Badezimmer" }, OPEN), null);
  assert.equal(matchReply({ ...base, subject: "Re: Verfügbarkeit: Haus Süd, 3 Schlafzimmer, 2 Badezimmer" }, [...OPEN, { ...OPEN[0], request: "r9", message_id: "<z@z>" }]), null);
  assert.equal(matchReply({ ...base, subject: "Newsletter" }, OPEN), null);
});
test("inbox: opens only the matching mails, read-only, ignores our own", async () => {
  const opened = [], box = [{ uid: 1, envelope: { messageId: "<n@n>", subject: "Newsletter", from: [{ address: "a@b.c" }] }, headers: "" }, { uid: 2, envelope: { messageId: "<v@v>", subject: "AW", from: [{ address: "Vendor@x.ch" }], inReplyTo: "<rebook-1@gmail.com>" }, headers: Buffer.from("References: <q@q>\r\n <rebook-1@gmail.com>\r\n") }, { uid: 3, envelope: { messageId: "<o@o>", subject: "AW", from: [{ address: "office@gmail.com" }], inReplyTo: "<rebook-1@gmail.com>" }, headers: "" }];
  let ro; const imap = () => ({ connect: async () => {}, getMailboxLock: async (_, o) => { ro = o.readOnly; return { release() {} }; }, search: async () => [1, 2, 3], async *fetch() { yield* box; }, fetchOne: async (u) => { opened.push(u); return { source: "x" }; }, logout: async () => {} });
  const r = await readInbox({ cfg: { gmailUser: "office@gmail.com" }, open: OPEN, createImap: imap, parseMail: async () => ({ text: "Ja, frei", attachments: [{ filename: "a.pdf" }] }), log: quiet });
  assert.deepEqual(opened, ["2"]); assert.equal(ro, true); assert.equal(r.length, 1); assert.equal(r[0].request, "r1"); assert.match(r[0].text, /Ja, frei[\s\S]*1 attachment: a\.pdf/);
});

const answer = (o) => async (url, i) => { answer.last = JSON.parse(i.body); return { ok: true, json: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(o) }], usage: { input_tokens: 10, output_tokens: 5 } }) }; };
test("reply is read by the AI without contact data and quoted text; the result is passed on; usage is logged", async () => {
  const body = "Guten Tag\nJa, frei. Tel +41 79 123 45 67, me@x.ch\n\nAm 27.12.2026 um 10:00 schrieb Rebook:\n> Sehr geehrte Damen";
  const w = world([{ id: "e", type: "vendor.email.received", request: REQ, property: PROP, message: { id: "m1", body, trusted: true } }], { env: { ANTHROPIC_API_KEY: "sk" }, fetch: answer({ classification: "available", confidence: 0.95, dates_match: true, price: null, summary: "Yes" }) });
  await runWorker(w.deps); const u = answer.last.messages[0].content; assert.ok(!/79 123|me@x|Sehr geehrte/.test(u)); assert.match(u, /Ja, frei/);
  const a = got(w, "worker_apply_reply")[0].p_a; assert.equal(a.by, "ai"); assert.equal(a.classification, "available"); assert.equal(got(w, "worker_ai_log")[0].p.in, 10); assert.ok(!JSON.stringify(w.calls).includes('"sk"'));
});
test("no key, AI off, error or timeout → rules only: always for a person to read", async () => {
  const m = { body: "Ja, die Wohnung ist frei.", property: PROP, request: REQ };
  for (const [env, fetch] of [[{}, null], [{ ANTHROPIC_API_KEY: "k", AI_ENABLED: "off" }, answer({})], [{ ANTHROPIC_API_KEY: "k" }, async () => ({ ok: false, status: 400, text: async () => "" })], [{ ANTHROPIC_API_KEY: "k" }, (_, i) => new Promise((_, no) => i.signal.addEventListener("abort", () => no(new Error("x"))))]]) {
    const r = await readVendorReply(m, { env, fetch, timeoutMs: 50 }); assert.equal(r.by, "rules"); assert.equal(r.classification, "manual_review"); assert.match(r.summary, /yes/);
  }
  assert.match(byRules("Leider bereits vermietet").summary, /no/);
});
test("second provider takes over; provider order from the settings", async () => {
  const env = { ANTHROPIC_API_KEY: "a", OPENAI_API_KEY: "o", OPENAI_MODEL: "m" }; assert.deepEqual(aiConfig(env).map((p) => p.name), ["anthropic", "openai"]); assert.deepEqual(aiConfig({ ...env, AI_PRIMARY_PROVIDER: "openai" }).map((p) => p.name), ["openai", "anthropic"]); assert.equal(aiConfig({ OPENAI_API_KEY: "o" }).length, 0);
  const log = []; const r = await askAI({ module: "t", name: "n", schema: {}, system: "", user: "" }, { env, log: async (x) => log.push(x), fetch: async (u) => (/anthropic/.test(u) ? { ok: false, status: 404, text: async () => "secret body" } : { ok: true, json: async () => ({ choices: [{ message: { content: '{"x":1}' } }], usage: {} }) }) });
  assert.equal(r.provider, "openai"); assert.deepEqual(log.map((l) => l.ok), [false, true]); assert.equal(log[0].error, "BAD_MODEL");
});
test("whatever the model returns is made safe; quoted text and signatures are cut", () => {
  const t = tidy({ classification: "BOOK NOW", confidence: 7, price: "1e99", dates_match: "true", summary: "call +41 79 123 45 67\u0000" }); assert.equal(t.classification, "manual_review"); assert.equal(t.confidence, 1); assert.equal(t.price, null); assert.equal(t.dates_match, false); assert.equal(t.summary, "call [phone]");
  assert.equal(newText("Yes\n\nOn Sat, 27 Dec 2026 at 10:00, Rebook <a@b.ch>\nwrote:\n> old"), "Yes"); assert.equal(newText("Nein\n\nVon: Rebook\nGesendet: heute\nAn: x"), "Nein"); assert.equal(newText("> only quote"), "");
  assert.equal(redact("CH93 0076 2011 6238 5295 7 https://x.y"), "[iban] [link]");
});
test("the old availability mail stays as it was", () => { assert.match(buildAvailabilityEmail(PROP, "R").text, /während des WEF verfügbar/); assert.ok(!/Zeitraum/.test(buildAvailabilityEmail(PROP, "R").text)); });
