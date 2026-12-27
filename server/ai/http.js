import { createClient } from "@supabase/supabase-js";
import { TEXT } from "./chat.js";
import { readConfig } from "../availability/handler.js";

/** Shared start of the AI functions: method, setup, origin, login. → { sb, user } or null (already answered) */
export async function open(req, res) {
  res.setHeader("Cache-Control", "no-store"); res.setHeader("X-Content-Type-Options", "nosniff");
  const no = (code, message) => { res.status(code).json({ ok: false, message }); return null; };
  if (req.method !== "POST") return no(405, "Invalid request.");
  if (!/^application\/json/i.test(req.headers["content-type"] || "") || !req.body || typeof req.body !== "object") return no(415, "Invalid request.");
  const origin = req.headers.origin, host = req.headers["x-forwarded-host"] || req.headers.host;
  if (origin && ![`https://${host}`, `http://${host}`].includes(origin)) return no(403, "Invalid request.");
  const cfg = readConfig(process.env);
  if (!cfg.supabaseUrl || !cfg.supabaseKey || String(process.env.WORKER_SECRET || "").trim().length < 32) return no(503, "The assistant is not set up yet.");
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!/^[A-Za-z0-9._-]{20,4096}$/.test(token)) return no(401, TEXT.NOT_ALLOWED);
  const sb = createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return no(401, TEXT.NOT_ALLOWED);
  return { sb, user: data.user };
}

