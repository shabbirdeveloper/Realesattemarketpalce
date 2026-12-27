/**
 * Background worker: takes events from the database queue and does the outside work
 * (send the vendor mail, read the replies). It has no database rights of its own:
 * everything goes through the worker_* functions with WORKER_SECRET.
 * deps: { env, rpc(name, args) → { data, error }, createTransport, createImap, parseMail, fetch, log }
 */
import { buildAvailabilityEmail, resolveVendorEmail } from "../availability/email.js";
import { readConfig } from "../availability/handler.js";
import { readInbox } from "./inbox.js";
import { readVendorReply } from "../ai/vendorReply.js";

export async function runWorker(deps, { limit = 10, inbox = false } = {}) {
  const { env, log = console } = deps, key = String(env.WORKER_SECRET || "").trim();
  const rpc = async (name, args = {}) => {
    const { data, error } = await deps.rpc(name, { p_key: key, ...args });
    if (error) throw new Error(`${name}: ${error.message}`);
    return data;
  };
  const cfg = readConfig(env), out = { mails: 0, replies: 0, done: 0, failed: 0 };

  // 1. new replies → saved once, each becomes an event
  if (inbox && !cfg.problems.includes("GMAIL_USER") && !cfg.problems.includes("GMAIL_APP_PASSWORD")) {
    try {
      const open = (await rpc("worker_open_mail")) || [];
      for (const m of await readInbox({ cfg, open, createImap: deps.createImap, parseMail: deps.parseMail, log })) {
        const isNew = await rpc("worker_mail_received", { p_request: m.request, p_message_id: m.messageId, p_thread: m.thread, p_from: m.from, p_subject: m.subject, p_body: m.text });
        if (isNew) out.replies++;
      }
    } catch (e) { out.inboxError = `${e?.authenticationFailed ? "Gmail refused the login for reading (IMAP)" : e?.message || e}`.slice(0, 160); log.error("[worker] inbox:", out.inboxError); }
  }

  // 2. the queue
  const steps = {
    "booking.request.created": async (e) => {
      if (e.mailed) return "already sent";
      if (!["pending", "awaiting_vendor"].includes(e.request.status)) return `not needed: ${e.request.status}`;
      if (cfg.problems.length) throw new Error(`Mail is not set up: ${cfg.problems.join(", ")}`); // names of the settings, never values
      const to = await resolveVendorEmail(e.property, env);
      const { subject, text } = buildAvailabilityEmail(e.property, cfg.senderName, { from: e.request.check_in, to: e.request.check_out });
      const messageId = `<rebook-${e.request.id}@${cfg.gmailUser.split("@")[1]}>`; // the same on a second try
      let info;
      try {
        info = await deps.createTransport(cfg).sendMail({ from: { name: cfg.senderName, address: cfg.gmailUser }, to, subject, text, messageId, xMailer: false, disableFileAccess: true, disableUrlAccess: true });
      } catch (x) { throw new Error(`Mail not sent: ${x?.code || "ERROR"} ${x?.responseCode || ""}`.trim()); }
      if (!info?.accepted?.length) throw new Error("The mail server refused the address");
      out.mails++;
      await rpc("worker_mail_sent", { p_request: e.request.id, p_message_id: info.messageId || messageId, p_to: to, p_subject: subject, p_body: text });
      return "vendor mail sent";
    },
    "vendor.email.received": async (e) => {
      const a = await readVendorReply({ body: e.message?.body, property: e.property, request: e.request }, {
        env, fetch: deps.fetch, log: (x) => rpc("worker_ai_log", { p: x }).catch((err) => log.error("[worker] ai log:", err.message)),
      });
      return rpc("worker_apply_reply", { p_message: e.message.id, p_a: a });
    },
  };
  for (const e of (await rpc("worker_claim", { p_limit: limit })) || []) {
    try {
      const note = await (steps[e.type] || (async () => "nothing to do"))(e);
      await rpc("worker_done", { p_event: e.id, p_ok: true, p_note: note });
      out.done++;
    } catch (x) {
      out.failed++;
      log.error(`[worker] ${e.type} ${e.id}:`, x?.message);
      await rpc("worker_done", { p_event: e.id, p_ok: false, p_note: String(x?.message || x).slice(0, 280) }).catch((y) => log.error("[worker]", y.message));
    }
  }
  return out;
}
