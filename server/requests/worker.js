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
import { checkProposal, checkContract, summarise } from "../ai/checks.js";

export async function runWorker(deps, { limit = 10, inbox = false } = {}) {
  const { env, log = console } = deps, key = String(env.WORKER_SECRET || "").trim();
  const rpc = async (name, args = {}) => {
    const { data, error } = await deps.rpc(name, { p_key: key, ...args });
    if (error) throw new Error(`${name}: ${error.message}`);
    return data;
  };
  const cfg = readConfig(env), out = { mails: 0, replies: 0, done: 0, failed: 0 };

  // switches, models and budget from the AI Center; before fix33 is run only the environment variables count
  let ai = null; try { ai = await rpc("worker_ai_config"); } catch (e) { if (!/find|exist/i.test(e.message)) { log.error("[worker] ai config:", e.message); ai = { config: null, modules: {} }; } } // unknown switches = off
  const aiDeps = (module) => ({
    env: ai && !(module in ai.modules) ? { ...env, AI_ENABLED: "off" } : env, conf: ai?.config || null, moduleModel: ai?.modules?.[module] || "", fetch: deps.fetch,
    log: (x) => rpc("worker_ai_log", { p: x }).catch((err) => log.error("[worker] ai log:", err.message)),
  });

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
      const a = await readVendorReply({ body: e.message?.body, property: e.property, request: e.request }, aiDeps("vendor_email"));
      const result = await rpc("worker_apply_reply", { p_message: e.message.id, p_a: a });
      // a second mail after the case is decided (for example a cancellation) must not get lost
      if (/^ignored/.test(String(result)) && ai) await rpc("worker_save_review", { p_kind: "vendor_reply", p_entity: e.request.id, p_title: `${e.request.reference}, ${e.property.title}`, p_checks: [{ ok: null, text: `The owner wrote again after the request was "${e.request.status}"` }, { ok: null, text: `Reads like: ${(a.topic || a.classification).replace(/_/g, " ")}` }], p_summary: a.summary, p_by_ai: a.by === "ai" });
      return result;
    },
    "proposal.submitted": async (e) => {
      if (!e.proposal || e.proposal.status !== "pending") return "not needed any more";
      const checks = checkProposal(e.proposal), s = await summarise("proposal", checks, e.entity_id, aiDeps("proposal"));
      await rpc("worker_save_review", { p_kind: "proposal", p_entity: e.entity_id, p_title: e.proposal.name, p_checks: checks, p_summary: s.summary, p_by_ai: s.by_ai });
      return `checked: ${checks.filter((x) => x.ok === false).length} problems`;
    },
    "contract.issued": async (e) => {
      if (!e.contract) return "not needed any more";
      const checks = checkContract(e.contract, e.proposal), s = await summarise("contract", checks, e.entity_id, aiDeps("contract"));
      await rpc("worker_save_review", { p_kind: "contract", p_entity: e.entity_id, p_title: e.proposal?.name || "", p_checks: checks, p_summary: s.summary, p_by_ai: s.by_ai });
      return `checked: ${checks.filter((x) => x.ok === false).length} problems`;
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
