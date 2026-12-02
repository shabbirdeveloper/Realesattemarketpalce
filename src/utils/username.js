/**
 * Username logins (e.g. demo agents) without a real email.
 * Supabase needs an email, so "demo1" is stored as "demo1@agents.rebooksp.vercel.app".
 * No email is ever sent to it — the admin creates the login already confirmed.
 */
export const USERNAME_DOMAIN = "agents.rebooksp.vercel.app";

/** "demo1" → "demo1@agents.rebooksp.vercel.app"; real emails pass through unchanged. */
export function loginEmail(value) {
  const v = String(value || "").trim().toLowerCase();
  if (!v || v.includes("@")) return v;
  return `${v}@${USERNAME_DOMAIN}`;
}

/** Valid username: 3–30 letters, numbers, dot, dash or underscore. */
export function isUsername(value) {
  return /^[a-z0-9._-]{3,30}$/i.test(String(value || "").trim());
}

/** Show "demo1" instead of the internal address. */
export function displayLogin(email) {
  const e = String(email || "");
  return e.endsWith(`@${USERNAME_DOMAIN}`) ? e.slice(0, -USERNAME_DOMAIN.length - 1) : e;
}
