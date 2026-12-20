import { supabase } from "../lib/supabase.js";

export const AVAILABILITY_SENT = "Your property availability request has been sent successfully.";
export const AVAILABILITY_FAILED = "Unable to send your request. Please try again.";

/**
 * Ask the server to e-mail the vendor about one property.
 * Only the property id is sent — the server reads the details from the
 * database and decides the recipient. Returns { ok, message }.
 */
export async function sendAvailabilityRequest(propertyId) {
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) return { ok: false, message: "Please sign in again to send a request." };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    const res = await fetch("/api/availability-request", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ propertyId }),
      signal: ctrl.signal,
    });
    let body = null;
    try { body = await res.json(); } catch { /* not JSON */ }
    if (res.ok && body?.ok) return { ok: true, message: AVAILABILITY_SENT, requestId: body.requestId };
    // clear reasons the person can act on; everything else is the standard failure text
    if ([401, 403, 404, 409, 429].includes(res.status) && body?.error) return { ok: false, message: body.error };
    return { ok: false, message: AVAILABILITY_FAILED, detail: typeof body?.detail === "string" ? body.detail : "" };
  } catch {
    return { ok: false, message: AVAILABILITY_FAILED };
  } finally {
    clearTimeout(timer);
  }
}
