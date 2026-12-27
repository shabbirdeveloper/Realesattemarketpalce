/**
 * Availability request e-mail — subject, body and recipient.
 * Plain text only: no links, no website name, no logo, no tracking, no footer.
 * Server-side only (imported by /api/availability-request).
 */

const MAX_NAME = 150;

/** One clean line: no line breaks / control characters (blocks header injection), no links. */
export function cleanLine(value, max = MAX_NAME) {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ") // CR, LF, tabs, other control chars
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "") // never put a web address into the e-mail
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

const count = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n < 1000 ? Math.floor(n) : 0;
};

/**
 * Subject:  Verfügbarkeit: [Objekt], [n] Schlafzimmer, [n] Badezimmer
 * Body:     the client-approved text, in German only (Swiss spelling: "Grüsse").
 */
const swissDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || "")); return m ? `${m[3]}.${m[2]}.${m[1]}` : ""; };
/** period: { from, to } (ISO dates) → the asked dates are written into the text (booking requests). */
export function buildAvailabilityEmail(property, senderName, period = null) {
  const name = cleanLine(property?.title) || "Objekt";
  const beds = count(property?.bedrooms);
  const baths = count(property?.bathrooms);
  const sender = cleanLine(senderName, 80);
  const a = swissDate(period?.from), b = swissDate(period?.to);
  const dates = a && b ? `${a} bis ${b}` : "";

  // "Schlafzimmer" / "Badezimmer" are the same for 1 and for more
  const subject = `Verfügbarkeit: ${name}, ${beds} Schlafzimmer, ${baths} Badezimmer`;
  const text = [
    "Sehr geehrte Damen und Herren",
    "",
    dates ? "Gerne möchten wir prüfen, ob die folgende Unterkunft im gewünschten Zeitraum verfügbar ist." : "Gerne möchten wir prüfen, ob die folgende Unterkunft während des WEF verfügbar ist.",
    "",
    `Objekt: ${name}`,
    `Schlafzimmer: ${beds}`,
    `Badezimmer: ${baths}`,
    ...(dates ? [`Gewünschter Zeitraum: ${dates}`] : []),
    "",
    "Für eine kurze Rückmeldung zur Verfügbarkeit sowie Fotos und Preisangaben für unseren Kunden wären wir Ihnen dankbar.",
    "",
    "Freundliche Grüsse",
    sender,
  ].join("\n");

  return { subject, text };
}

const EMAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}$/;
/** Strict, ASCII-only e-mail check (no display names, no lists, no line breaks). */
export const isEmail = (v) => typeof v === "string" && v.length <= 254 && EMAIL_RE.test(v);

/**
 * Who receives the request.
 * Testing phase: every property goes to VENDOR_EMAIL.
 * Later: return the vendor's own address here (for example looked up from the
 * property's vendor code) — the rest of the code stays the same. The address
 * ALWAYS comes from the server (environment / database), never from the browser.
 */
export async function resolveVendorEmail(property, env, lookupVendorEmail = null) {
  if (env.VENDOR_EMAIL_MODE === "per-vendor" && typeof lookupVendorEmail === "function") {
    const own = await lookupVendorEmail(property).catch(() => null);
    if (isEmail(own)) return own;
  }
  const fallback = String(env.VENDOR_EMAIL || "").trim().replace(/^(["'])(.*)\1$/, "$2").trim();
  return isEmail(fallback) ? fallback : null;
}
