/**
 * Country gate for the agent portal.
 * The allowed countries are set by the admin (Admin → Agents → Login countries)
 * and stored in Supabase. If the setting can't be loaded we fall back to the
 * original list below.
 * Looks up the visitor's country by IP (two free services, with fallback).
 * If BOTH lookups fail (network/ad-blocker), we fail open so a geo-API
 * outage can never lock real agents out.
 */
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";

export const DEFAULT_COUNTRIES = ["TZ", "CH", "DZ"];

/** "CH" → "Switzerland" */
export function countryName(code) {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

/** Current admin setting: { enabled, countries: ["TZ", …] } */
export async function getAgentCountries() {
  if (!isSupabaseConfigured) return { enabled: true, countries: DEFAULT_COUNTRIES };
  const { data, error } = await supabase.rpc("agent_login_countries");
  if (error || !data) return { enabled: true, countries: DEFAULT_COUNTRIES, missing: true };
  const countries = String(data.countries || "")
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter((c) => /^[A-Z]{2}$/.test(c));
  return { enabled: data.enabled !== false, countries };
}

/** Admin only: save the list (+ on/off). */
export async function saveAgentCountries(countries, enabled) {
  const { data, error } = await supabase.rpc("set_agent_login_countries", {
    p_codes: countries,
    p_enabled: enabled,
  });
  if (error) throw error;
  return data;
}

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

/** Returns { allowed, country, countries } — country is the ISO code or null if unknown. */
export async function checkAgentCountry() {
  const setting = await getAgentCountries();
  if (!setting.enabled) return { allowed: true, country: null, countries: setting.countries };
  const code =
    (await lookup("https://ipwho.is/", (j) => j.country_code)) ||
    (await lookup("https://ipapi.co/json/", (j) => j.country_code));
  if (!code) return { allowed: true, country: null, countries: setting.countries }; // lookup failed → fail open
  const c = code.toUpperCase();
  return { allowed: setting.countries.includes(c), country: c, countries: setting.countries };
}
