/**
 * Country gate for the agent portal.
 * Agents may only sign in from Tanzania (TZ), Switzerland (CH) or Algeria (DZ).
 * Looks up the visitor's country by IP (two free services, with fallback).
 * If BOTH lookups fail (network/ad-blocker), we fail open so a geo-API
 * outage can never lock real agents out.
 */
export const ALLOWED_COUNTRIES = ["TZ", "CH", "DZ"];

async function lookup(url, pick) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    const j = await r.json();
    return pick(j) || null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

/** Returns { allowed, country } — country is the ISO code or null if unknown. */
export async function checkAgentCountry() {
  const code =
    (await lookup("https://ipwho.is/", (j) => j.country_code)) ||
    (await lookup("https://ipapi.co/json/", (j) => j.country_code));
  if (!code) return { allowed: true, country: null }; // lookup failed → fail open
  return { allowed: ALLOWED_COUNTRIES.includes(code.toUpperCase()), country: code.toUpperCase() };
}
