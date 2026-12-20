/**
 * POST /api/availability-request  — body: { "propertyId": "<uuid>" }
 *
 * 1. Only POST, JSON, from our own site, with a signed-in user's Supabase token.
 * 2. The property is read from the database WITH the user's token (row-level security),
 *    so a user can only ask about properties they are allowed to see.
 * 3. begin_availability_request (database) checks the role, duplicates and rate limits
 *    and writes the log row; finish_availability_request closes it.
 * 4. The e-mail goes from our Gmail account to the vendor (address from the server only).
 *
 * Every dependency is passed in, so the same code runs on Vercel and in the tests.
 */
import { buildAvailabilityEmail, resolveVendorEmail, isEmail } from "./email.js";

export const MESSAGES = {
  sent: "Your property availability request has been sent successfully.",
  failed: "Unable to send your request. Please try again.",
  duplicate: "You already sent a request for this property in the last 24 hours.",
  rate: "Too many requests. Please wait a few minutes and try again.",
  auth: "Please sign in again to send a request.",
  notAllowed: "Your account cannot send availability requests.",
  notFound: "This property could not be found.",
  bad: "Invalid request.",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOKEN_RE = /^[A-Za-z0-9._-]{20,4096}$/;

/* best-effort limit per server instance (the real limit is in the database) */
const hits = new Map();
function ipLimited(ip, now = Date.now(), max = 20, windowMs = 10 * 60 * 1000) {
  const key = String(ip || "unknown").slice(0, 64);
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) hits.clear();
  return list.length > max;
}

const out = (status, body) => ({ status, body });
const fail = (status, message = MESSAGES.failed) => out(status, { ok: false, error: message });

/** Read the configuration once per call; never returns secrets to the caller. */
/** "value", 'value' or value → value (people often paste the quotes into Vercel). */
const unquote = (v) => String(v ?? "").trim().replace(/^(["'])([\s\S]*)\1$/, "$2").trim();

export function readConfig(env) {
  const gmailUser = unquote(env.GMAIL_USER).toLowerCase();
  const appPassword = unquote(env.GMAIL_APP_PASSWORD).replace(/\s+/g, ""); // Google shows it in groups of 4
  const senderName = unquote(env.EMAIL_SENDER_NAME);
  const supabaseUrl = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || "").trim();
  const supabaseKey = String(env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || "").trim();
  const problems = [];
  if (!isEmail(gmailUser)) problems.push("GMAIL_USER");
  if (appPassword.length < 16) problems.push("GMAIL_APP_PASSWORD");
  if (!senderName) problems.push("EMAIL_SENDER_NAME");
  if (!isEmail(unquote(env.VENDOR_EMAIL))) problems.push("VENDOR_EMAIL");
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(supabaseUrl.replace(/\/+$/, ""))) problems.push("SUPABASE_URL");
  if (!supabaseKey) problems.push("SUPABASE_ANON_KEY");
  return { gmailUser, appPassword, senderName, supabaseUrl, supabaseKey, problems };
}

/** Is the call coming from our own site? (Browsers always send Origin on a cross-site POST.) */
function originAllowed(headers, env) {
  const origin = headers.origin;
  if (!origin) return true; // same-origin requests from some browsers / server tools; the token is still required
  let host;
  try { host = new URL(origin).host.toLowerCase(); } catch { return false; }
  const own = String(headers["x-forwarded-host"] || headers.host || "").toLowerCase();
  const extra = String(env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .map((s) => { try { return new URL(s).host; } catch { return s; } });
  return host === own || extra.includes(host);
}

/** Map a database error to a reply. */
function dbFailure(error) {
  const m = String(error?.message || "");
  if (/NOT_ALLOWED/.test(m)) return fail(403, MESSAGES.notAllowed);
  if (/NOT_FOUND/.test(m)) return fail(404, MESSAGES.notFound);
  if (/DUPLICATE/.test(m)) return fail(409, MESSAGES.duplicate);
  if (/RATE_LIMITED/.test(m)) return fail(429, MESSAGES.rate);
  return null;
}

/**
 * @param req  { method, headers (lower-case keys), body, ip }
 * @param deps { env, createSupabase(url, key, token), createTransport(config), log }
 * @returns    { status, body }
 */
export async function handleAvailabilityRequest(req, deps) {
  const { env, createSupabase, createTransport, log = console } = deps;
  const headers = req.headers || {};

  if (req.method !== "POST") return fail(405, MESSAGES.bad);
  if (!originAllowed(headers, env)) return fail(403, MESSAGES.bad);
  if (!/^application\/json\b/i.test(String(headers["content-type"] || ""))) return fail(415, MESSAGES.bad);
  if (ipLimited(req.ip)) return fail(429, MESSAGES.rate);

  // ---- input: only a property id; nothing else is used (no recipient, no text from the browser)
  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = null; } }
  const propertyId = body && typeof body === "object" ? body.propertyId : null;
  if (typeof propertyId !== "string" || !UUID_RE.test(propertyId)) return fail(400, MESSAGES.bad);

  const auth = String(headers.authorization || "");
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!TOKEN_RE.test(token)) return fail(401, MESSAGES.auth);

  const cfg = readConfig(env);
  if (cfg.problems.length) {
    log.error("[availability] server not configured:", cfg.problems.join(", ")); // names only, never values
    return fail(503);
  }

  const sb = createSupabase(cfg.supabaseUrl, cfg.supabaseKey, token);

  // ---- who is asking
  const { data: userData, error: userErr } = await sb.auth.getUser(token);
  if (userErr || !userData?.user?.id) return fail(401, MESSAGES.auth);
  const userId = userData.user.id;
  const { data: me } = await sb.from("profiles").select("role").eq("id", userId).maybeSingle();
  const isAdmin = me?.role === "admin";
  /** Failure reply; an admin also gets the technical reason (never a password) to fix the setup. */
  // which account was tried, masked (r•••s@gmail.com) + password length — never the password itself
  const mask = (e) => { const [a, d] = String(e).split("@"); return `${a.slice(0, 1)}•••${a.length > 1 ? a.slice(-1) : ""}@${d}`; };
  const setup = `Tried as ${mask(cfg.gmailUser)}, app password ${cfg.appPassword.length} characters.`;
  const failFor = (status, reason) =>
    (isAdmin && reason ? out(status, { ok: false, error: MESSAGES.failed, detail: `${String(reason).slice(0, 200)} — ${setup}` }) : fail(status));

  // ---- the property, read with the user's own rights (parameterised by the client library)
  const { data: property, error: propErr } = await sb
    .from("properties")
    .select("id,title,bedrooms,bathrooms,archived_at,visible_agents,vendor_code")
    .eq("id", propertyId)
    .maybeSingle();
  if (propErr) {
    log.error("[availability] property read failed:", propErr.code || "", propErr.message);
    return fail(500);
  }
  if (!property || property.archived_at) return fail(404, MESSAGES.notFound);
  // hidden from agents → only the admin may ask about it
  if (property.visible_agents === false && !isAdmin) return fail(404, MESSAGES.notFound);

  // ---- role, duplicate and rate checks + log row (in the database, shared by every server instance)
  const { data: started, error: beginErr } = await sb.rpc("begin_availability_request", { p_property: propertyId });
  if (beginErr) {
    const known = dbFailure(beginErr);
    if (known) return known;
    log.error("[availability] begin failed:", beginErr.code || "", beginErr.message);
    return fail(503);
  }
  const requestId = started?.id;
  if (!requestId) return fail(500);
  const finish = async (ok, recipient, messageId, reason) => {
    const { error } = await sb.rpc("finish_availability_request", {
      p_id: requestId, p_ok: ok, p_recipient: recipient || null, p_message_id: messageId || null, p_reason: reason || null,
    });
    if (error) log.error("[availability] log update failed:", error.code || "", error.message);
  };

  // ---- recipient: from the server only
  const recipient = await resolveVendorEmail(property, env);
  if (!recipient) {
    await finish(false, null, null, "No vendor e-mail configured");
    return fail(503);
  }

  // ---- send
  const { subject, text } = buildAvailabilityEmail(property, cfg.senderName);
  try {
    const transport = createTransport(cfg);
    const info = await transport.sendMail({
      from: { name: cfg.senderName, address: cfg.gmailUser },
      to: recipient,
      subject,
      text, // plain text only — no html part
      xMailer: false,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    const accepted = Array.isArray(info?.accepted) && info.accepted.length > 0;
    if (!accepted) {
      const why = `Rejected by SMTP: ${String(info?.response || "").slice(0, 200)}`;
      await finish(false, recipient, info?.messageId, why);
      return failFor(502, why);
    }
    await finish(true, recipient, info.messageId, null);
    log.info?.(`[availability] sent request ${requestId} for property ${propertyId} by ${userId}`);
    return out(200, { ok: true, message: MESSAGES.sent, requestId });
  } catch (e) {
    // keep the reason for the log (no credentials are in SMTP errors), never send it to the browser
    const reason = `${e?.code || "ERROR"} ${e?.responseCode || ""} ${String(e?.response || e?.message || "").slice(0, 200)}`.trim();
    await finish(false, recipient, null, reason);
    log.error("[availability] send failed:", e?.code || "", e?.responseCode || "");
    return failFor(502, reason);
  }
}
