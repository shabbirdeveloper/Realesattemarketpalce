/**
 * Booking requests and timed offers (supabase/schema_requests_fix31.sql).
 * Every step is a database function; the browser never sets a status.
 */
import { supabase } from "../lib/supabase.js";

const call = async (fn, args) => { const { data, error } = await supabase.rpc(fn, args); if (error) throw error; return data; };
const PROPERTY = "properties(slug,location,numeric_price,vendor_code,property_images(url,sort_order))";
const LOG = "booking_request_log(id,status,text,created_at)";
const tidy = (r) => ({
  ...r,
  photo: [...(r.properties?.property_images || [])].sort((a, b) => a.sort_order - b.sort_order)[0]?.url || "",
  booking_request_log: [...(r.booking_request_log || [])].sort((a, b) => a.id - b.id),
  vendor_messages: [...(r.vendor_messages || [])].sort((a, b) => new Date(a.created_at) - new Date(b.created_at)),
});

/** Difference between the database clock and this computer, in ms. */
export async function clockOffset() {
  const t = Date.now(), now = await call("server_now");
  return new Date(now).getTime() - (t + Date.now()) / 2;
}
export async function myRequests({ agentId, delegationId } = {}) {
  let q = supabase.from("booking_requests").select(`*, delegations(name), ${PROPERTY}, ${LOG}`).order("created_at", { ascending: false }).limit(300);
  if (agentId) q = q.eq("agent_id", agentId);
  if (delegationId) q = q.eq("delegation_id", delegationId);
  const { data, error } = await q;
  if (error) throw error;
  return (data || []).map(tidy);
}
export async function submitRequest({ propertyId, checkIn, checkOut, guests, note, delegationId }) {
  return call("create_booking_request", { p_property: propertyId, p_in: checkIn, p_out: checkOut, p_guests: guests || null, p_note: note || "", p_delegation: delegationId || null });
}
/** Send the vendor mails now instead of waiting for the timer. If it fails, the timer does it. */
export async function wakeWorker() {
  try {
    const { data } = await supabase.auth.getSession(), token = data?.session?.access_token;
    if (token) await fetch("/api/worker", { method: "POST", headers: { Authorization: `Bearer ${token}` }, keepalive: true });
  } catch { /* the timer will do it */ }
}
export const answerOffer = (id, accept) => call("respond_offer", { p_request: id, p_accept: accept });
export const cancelRequest = (id, reason) => call("cancel_booking_request", { p_request: id, p_reason: reason || "" });

/* ---------- admin ---------- */
export async function adminRequests() {
  const { data, error } = await supabase.from("booking_requests")
    .select(`*, agents(id,name,email), delegations(name), ${PROPERTY}, ${LOG}, vendor_messages(id,direction,address,subject,body,trusted,analysis,created_at)`)
    .order("created_at", { ascending: false }).limit(300);
  if (error) throw error;
  return (data || []).map(tidy);
}
export const makeOffer = (id, { price, deposit, conditions, hours }) => call("admin_make_offer", { p_request: id, p_price_minor: Math.round(price * 100), p_deposit_minor: deposit == null ? null : Math.round(deposit * 100), p_conditions: conditions || "", p_hours: hours || null });
export const closeRequest = (id, note) => call("admin_close_request", { p_request: id, p_note: note || "" });
export const setExpiry = (id, date) => call("admin_set_expiry", { p_request: id, p_expires: date.toISOString() });
export const retryEvent = (id) => call("admin_retry_event", { p_event: id });

export async function offerSettings() {
  const [s, a, g] = await Promise.all([
    supabase.from("app_settings").select("key,value").in("key", ["offer_hours", "offer_mode"]),
    supabase.from("agent_offer_settings").select("agent_id,offer_hours"),
    supabase.from("agents").select("id,name").order("name"),
  ]);
  const bad = s.error || a.error || g.error; if (bad) throw bad;
  const m = Object.fromEntries((s.data || []).map((x) => [x.key, x.value]));
  return { hours: Number(m.offer_hours) || 48, mode: m.offer_mode === "manual" ? "manual" : "auto", perAgent: Object.fromEntries((a.data || []).map((x) => [x.agent_id, x.offer_hours])), agents: g.data || [] };
}
export const saveOfferSettings = (hours, mode) => call("admin_offer_settings", { p_hours: hours, p_mode: mode, p_needs_approval: true });
export async function saveAgentHours(agentId, hours) {
  const { error } = hours
    ? await supabase.from("agent_offer_settings").upsert({ agent_id: agentId, offer_hours: hours, updated_at: new Date().toISOString() })
    : await supabase.from("agent_offer_settings").delete().eq("agent_id", agentId);
  if (error) throw error;
}
/** Queue health and AI use of the last 30 days. */
export async function automationState() {
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [bad, wait, ai] = await Promise.all([
    supabase.from("system_events").select("id,type,entity_id,last_error,finished_at").eq("status", "failed").order("created_at", { ascending: false }).limit(50),
    supabase.from("system_events").select("id,created_at,last_error").in("status", ["pending", "processing"]).in("type", ["booking.request.created", "vendor.email.received"]).order("created_at").limit(50),
    supabase.from("ai_usage").select("provider,model,ok,tokens_in,tokens_out").gte("created_at", since).limit(1000),
  ]);
  const err = bad.error || wait.error || ai.error; if (err) throw err;
  return { failed: bad.data || [], waiting: wait.data || [], ai: ai.data || [] };
}
