import { createClient } from "@supabase/supabase-js";

/**
 * Single Supabase client for the app.
 *
 * SECURITY: the browser must only ever use the PUBLIC "anon" key.
 * If a service_role ("master") key is configured by mistake, the client
 * is NOT created — the master key bypasses all row-level security.
 */
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

function keyRole(key) {
  try {
    const part = String(key).split(".")[1];
    const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    return json.role || null;
  } catch {
    return null; // new-style sb_publishable_ keys are not JWTs — fine
  }
}

const isMasterKey =
  String(anonKey || "").startsWith("sb_secret_") || keyRole(anonKey) === "service_role";

if (isMasterKey) {
  // eslint-disable-next-line no-console
  console.error("Refusing to start: a service_role/secret key was configured as VITE_SUPABASE_ANON_KEY.");
}

export const isSupabaseConfigured = Boolean(url && anonKey && !isMasterKey);

export const supabase = isSupabaseConfigured
  ? createClient(url, anonKey)
  : null;
