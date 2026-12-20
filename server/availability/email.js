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
const word = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * Subject:  Availability: [Property Name], [Bedrooms] Bedrooms, [Bathrooms] Bathrooms
 * Body:     the client-approved text, first in German (Swiss spelling), then in English.
 */
export function buildAvailabilityEmail(property, senderName) {
  const name = cleanLine(property?.title) || "Property";
  const beds = count(property?.bedrooms);
  const baths = count(property?.bathrooms);
  const sender = cleanLine(senderName, 80);

  const subject = `Availability: ${name}, ${word(beds, "Bedroom")}, ${word(baths, "Bathroom")}`;
  const text = [
    // ---- Deutsch
    "Sehr geehrte Damen und Herren",
    "",
    "Gerne möchten wir prüfen, ob die folgende Unterkunft während des WEF verfügbar ist.",
    "",
    `Objekt: ${name}`,
    `Schlafzimmer: ${beds}`,
    `Badezimmer: ${baths}`,
    "",
    "Für eine kurze Rückmeldung zur Verfügbarkeit sowie Fotos und Preisangaben für unseren Kunden wären wir Ihnen dankbar.",
    "",
    "Freundliche Grüsse",
    sender,
    "",
    "----------------------------------------",
    "",
    // ---- English
    "Dear Ladies and Gentlemen,",
    "",
    "We would like to check whether the following property is available for the WEF period.",
    "",
    `Property: ${name}`,
    `Bedrooms: ${beds}`,
    `Bathrooms: ${baths}`,
    "",
    "We would appreciate a short response confirming availability, along with property photos and pricing for our client.",
    "",
    "Best regards,",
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
