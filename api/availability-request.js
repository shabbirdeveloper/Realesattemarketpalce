/**
 * Vercel serverless function (Node.js) — POST /api/availability-request
 * Sends the "Check Availability" e-mail from our Gmail account (Nodemailer + Gmail SMTP).
 * Credentials come ONLY from Vercel environment variables (never from the browser, never in Git):
 *   GMAIL_USER, GMAIL_APP_PASSWORD, VENDOR_EMAIL, EMAIL_SENDER_NAME
 * The logic lives in server/availability/handler.js.
 */
import nodemailer from "nodemailer";
import { createClient } from "@supabase/supabase-js";
import { handleAvailabilityRequest } from "../server/availability/handler.js";

let cached = null; // one SMTP connection setup per warm instance
function createTransport(cfg) {
  const key = `${cfg.gmailUser}:${cfg.appPassword.length}:${cfg.appPassword.slice(-2)}`; // new password → new connection
  if (cached && cached.key === key) return cached.transport;
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true, // TLS from the first byte
    auth: { user: cfg.gmailUser, pass: cfg.appPassword },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  cached = { key, transport };
  return transport;
}

function createSupabase(url, key, token) {
  return createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export const config = { maxDuration: 20 };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  let result;
  try {
    result = await handleAvailabilityRequest(
      {
        method: req.method,
        headers: req.headers,
        body: req.body,
        ip: String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim(),
      },
      { env: process.env, createSupabase, createTransport, log: console }
    );
  } catch (e) {
    console.error("[availability] unexpected error:", e?.name || "Error");
    result = { status: 500, body: { ok: false, error: "Unable to send your request. Please try again." } };
  }
  res.status(result.status).json(result.body);
}
