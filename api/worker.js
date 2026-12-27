/**
 * /api/worker — runs the background worker (server/requests/worker.js).
 *  - Timer (Supabase pg_cron, every 2 minutes): Authorization: Bearer <WORKER_SECRET> → queue + inbox.
 *  - Signed-in user, right after submitting a request: Supabase token → queue only, so the vendor mail leaves at once.
 * The answer to a user never contains details.
 */
import { timingSafeEqual, createHash } from "node:crypto";
import nodemailer from "nodemailer";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { createClient } from "@supabase/supabase-js";
import { runWorker } from "../server/requests/worker.js";
import { readConfig } from "../server/availability/handler.js";

export const config = { maxDuration: 60 };
const sha = (v) => createHash("sha256").update(String(v)).digest();
const createTransport = (cfg) => nodemailer.createTransport({
  host: "smtp.gmail.com", port: 465, secure: true, auth: { user: cfg.gmailUser, pass: cfg.appPassword },
  connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000, disableFileAccess: true, disableUrlAccess: true,
});
const createImap = (cfg) => new ImapFlow({ host: "imap.gmail.com", port: 993, secure: true, auth: { user: cfg.gmailUser, pass: cfg.appPassword }, logger: false, socketTimeout: 20000, greetingTimeout: 8000 });

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") return res.status(405).json({ ok: false });
  const secret = String(process.env.WORKER_SECRET || "").trim(), token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  const cfg = readConfig(process.env);
  if (secret.length < 32 || !cfg.supabaseUrl || !cfg.supabaseKey) return res.status(503).json({ ok: false, error: "The worker is not set up yet." });
  if (!token) return res.status(401).json({ ok: false });
  const sb = createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const timer = timingSafeEqual(sha(token), sha(secret));
  if (!timer) {
    const { data, error } = await sb.auth.getUser(token);
    if (error || !data?.user) return res.status(401).json({ ok: false });
  }
  try {
    const out = await runWorker({ env: process.env, rpc: (n, a) => sb.rpc(n, a), createTransport, createImap, parseMail: (s) => simpleParser(s, { skipHtmlToText: false }), fetch: globalThis.fetch, log: console }, { limit: timer ? 15 : 5, inbox: timer });
    return res.status(200).json(timer ? { ok: true, ...out } : { ok: true });
  } catch (e) {
    console.error("[worker]", e?.message || e);
    return res.status(500).json({ ok: false });
  }
}
