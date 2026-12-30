/**
 * Rebook — Booking / Delegation / Quotation service layer.
 * All sensitive logic (pricing, booking, share links) runs inside Postgres
 * functions; this file only calls them and does simple CRUD guarded by RLS.
 */
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";

const need = () => {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured.");
};

export const chf = (minor) =>
  minor == null ? "—" : "CHF " + (minor / 100).toLocaleString("en-US");

/* ---------------- Delegations ---------------- */

export async function listDelegations(agentId) {
  need();
  const { data, error } = await supabase
    .from("delegations")
    .select("*, delegation_items(id,status,property_id)")
    .eq("agent_id", agentId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data || [];
}

export async function createDelegation(row) {
  need();
  const { data, error } = await supabase
    .from("delegations").insert(row).select().single();
  if (error) throw error;
  return data;
}

export async function deleteDelegation(id) {
  need();
  // remove items first (FK), then the delegation itself
  const { error: e1 } = await supabase.from("delegation_items").delete().eq("delegation_id", id);
  if (e1) throw e1;
  const { error } = await supabase.from("delegations").delete().eq("id", id);
  if (error) throw error;
}

export async function updateDelegation(id, patch) {
  need();
  const { error } = await supabase
    .from("delegations").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

export async function getDelegation(id) {
  need();
  const { data, error } = await supabase
    .from("delegations")
    .select("*, delegation_items(*, properties(title,slug,location,property_type,booking_mode,visible_agents), inventory_groups(name,capacity,quantity))")
    .eq("id", id).single();
  if (error) throw error;
  return data;
}

/* ---------------- Basket items ---------------- */

export async function addItem(row) {
  need();
  const { data, error } = await supabase
    .from("delegation_items").insert(row).select().single();
  if (error) throw error;
  return data;
}

export async function removeItem(id) {
  need();
  const { error } = await supabase
    .from("delegation_items").update({ status: "removed" }).eq("id", id);
  if (error) throw error;
}

export async function itemPrice(itemId) {
  need();
  const { data, error } = await supabase.rpc("item_price", { p_item: itemId });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

/* ---------------- Inventory & availability ---------------- */

export async function listGroups(propertyId) {
  need();
  const { data, error } = await supabase
    .from("inventory_groups")
    .select("*, rate_cards(*)")
    .eq("property_id", propertyId)
    .eq("active", true)
    .order("created_at");
  if (error) throw error;
  return data || [];
}

export async function groupAvailability(groupId, checkIn, checkOut) {
  need();
  const { data, error } = await supabase.rpc("group_availability", {
    p_group: groupId, p_in: checkIn, p_out: checkOut,
  });
  if (error) throw error;
  return data ?? 0;
}

export async function findMatchingProperties(checkIn, checkOut, guests = null, location = null) {
  need();
  const { data, error } = await supabase.rpc("find_matching_properties", {
    p_in: checkIn, p_out: checkOut, p_guests: guests, p_location: location || null,
  });
  if (error) throw error;
  return Array.isArray(data) ? data : [];
}

export async function shortlistCount(propertyId) {
  need();
  const { data, error } = await supabase.rpc("shortlist_count", { p_property: propertyId });
  if (error) return 0;
  return data ?? 0;
}

/* ---------------- Price requests ---------------- */

export async function createPriceRequest(row) {
  need();
  const { data, error } = await supabase
    .from("price_requests").insert(row).select().single();
  if (error) throw error;
  try {
    await supabase.rpc("notify", {
      p_recipient: null, p_audience: "admins",
      p_title: "New price request",
      p_body: "An agent requested a price.", p_link: "/admin/price-requests",
    });
  } catch { /* notification is best-effort */ }
  return data;
}

export async function listPriceRequests({ agentId = null } = {}) {
  need();
  let q = supabase
    .from("price_requests")
    .select("*, properties(title,slug), inventory_groups(name), agents(name,email), price_offers(*)")
    .order("created_at", { ascending: false });
  if (agentId) q = q.eq("agent_id", agentId);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

export async function respondPriceRequest(requestId, offer) {
  need();
  const { error: e1 } = await supabase.from("price_offers").insert({
    request_id: requestId, ...offer,
  });
  if (e1) throw e1;
  const { error: e2 } = await supabase
    .from("price_requests").update({ status: "Price Offered" }).eq("id", requestId);
  if (e2) throw e2;
}

export async function setRequestStatus(requestId, status) {
  need();
  const { error } = await supabase
    .from("price_requests").update({ status }).eq("id", requestId);
  if (error) throw error;
}

/* ---------------- Booking ---------------- */

export async function confirmBooking(delegationId) {
  need();
  const key = `${delegationId}:${Date.now().toString(36)}`;
  const { data, error } = await supabase.rpc("confirm_booking", {
    p_delegation: delegationId, p_idempotency: key,
  });
  if (error) throw error;
  return data;
}

export async function listBookings({ agentId = null } = {}) {
  need();
  let q = supabase
    .from("bookings")
    .select("*, booking_items(*), delegations(name), agents(name,email), invoices(*)")
    .order("created_at", { ascending: false });
  if (agentId) q = q.eq("agent_id", agentId);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

/** Security: record this login's IP/device; returns { new_ip, concurrent }. */
export async function logLogin() {
  need();
  const { data, error } = await supabase.rpc("log_login");
  if (error) throw error;
  return data;
}

/** IDs of this agent's delegations that already contain the property. */
export async function delegationsWithProperty(propertyId, agentId) {
  need();
  const { data, error } = await supabase
    .from("delegation_items")
    .select("delegation_id, delegations!inner(agent_id)")
    .eq("property_id", propertyId)
    .neq("status", "removed")
    .eq("delegations.agent_id", agentId);
  if (error) throw error;
  return [...new Set((data || []).map((r) => r.delegation_id))];
}

/** Remove a property from a delegation's basket (all its selected items). */
export async function removePropertyFromDelegation(delegationId, propertyId) {
  need();
  const { error } = await supabase
    .from("delegation_items")
    .update({ status: "removed" })
    .eq("delegation_id", delegationId)
    .eq("property_id", propertyId)
    .eq("status", "selected");
  if (error) throw error;
}

export async function removeBookingItem(itemId) {
  need();
  const { data, error } = await supabase.rpc("remove_booking_item", { p_item: itemId });
  if (error) throw error;
  return data;
}

export async function updateBookingItem(itemId, checkIn, checkOut, units) {
  need();
  const { data, error } = await supabase.rpc("update_booking_item", {
    p_item: itemId, p_in: checkIn, p_out: checkOut, p_units: units,
  });
  if (error) throw error;
  return data;
}

export async function replaceBookingItem(itemId, groupId, units = null) {
  need();
  const { data, error } = await supabase.rpc("replace_booking_item", {
    p_item: itemId, p_group: groupId, p_units: units,
  });
  if (error) throw error;
  return data;
}

export async function cancelBooking(bookingId) {
  need();
  const { data, error } = await supabase.rpc("cancel_booking", { p_booking: bookingId });
  if (error) throw error;
  return data;
}

/* ---------------- Calendar & blocking (admin) ---------------- */
export async function getPropertyCalendar(propertyId, from, to) {
  need();
  const { data, error } = await supabase.rpc("get_property_calendar", {
    p_property: propertyId, p_from: from, p_to: to,
  });
  if (error) throw error;
  return data || [];
}

export async function blockDates(groupId, from, to, note) {
  need();
  const { data, error } = await supabase.rpc("admin_block_dates", {
    p_group: groupId, p_from: from, p_to: to, p_note: note || null,
  });
  if (error) throw error;
  return data;
}

export async function unblockReservation(reservationId) {
  need();
  const { error } = await supabase.rpc("admin_unblock", { p_reservation: reservationId });
  if (error) throw error;
}

export async function occupancyReport(from, to) {
  need();
  const { data, error } = await supabase.rpc("occupancy_report", { p_from: from, p_to: to });
  if (error) throw error;
  return data;
}

/* ---------------- Quotations & sharing ---------------- */

export async function sendProposal(delegationId) {
  need();
  const { error } = await supabase.rpc("send_proposal", { p_delegation: delegationId });
  if (error) throw error;
}

export async function decideProposal(delegationId, approve, note = null) {
  need();
  const { error } = await supabase.rpc("decide_proposal", {
    p_delegation: delegationId, p_approve: approve, p_note: note,
  });
  if (error) throw error;
}

export async function clientRespond(token, action, comment = null) {
  const { error } = await supabase.rpc("client_respond", {
    p_token: token, p_action: action, p_comment: comment,
  });
  if (error) throw error;
}

export async function requestBookingConfirmation(delegationId, override = false) {
  need();
  const { error } = await supabase.rpc("request_booking_confirmation", {
    p_delegation: delegationId, p_override: override,
  });
  if (error) throw error;
}

export async function setPaymentDeadline(bookingId, deadline, note = null, applyIncrease = false) {
  need();
  const { error } = await supabase.rpc("set_payment_deadline", {
    p_booking: bookingId, p_deadline: deadline, p_note: note, p_apply_increase: applyIncrease,
  });
  if (error) throw error;
}

export async function recordPayment(bookingId, amountMinor, ref = null) {
  need();
  const { error } = await supabase.rpc("record_payment", {
    p_booking: bookingId, p_amount_minor: amountMinor, p_ref: ref,
  });
  if (error) throw error;
}

export async function markCheckIn(bookingId) {
  need();
  const { error } = await supabase.rpc("mark_check_in", { p_booking: bookingId });
  if (error) throw error;
}

export async function markCheckOut(bookingId) {
  need();
  const { error } = await supabase.rpc("mark_check_out", { p_booking: bookingId });
  if (error) throw error;
}

export async function issueQuotation(delegationId) {
  need();
  const { data, error } = await supabase.rpc("issue_quotation", {
    p_delegation: delegationId,
  });
  if (error) throw error;
  return data;
}

export async function listQuotations({ agentId = null, delegationId = null } = {}) {
  need();
  let q = supabase
    .from("quotations")
    .select("*, delegations(name), share_links(id,expires_at,revoked_at,created_at)")
    .order("created_at", { ascending: false });
  if (agentId) q = q.eq("agent_id", agentId);
  if (delegationId) q = q.eq("delegation_id", delegationId);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}

export async function getQuotation(id) {
  need();
  const { data, error } = await supabase
    .from("quotations")
    .select("*, quotation_items(*), delegations(name,client_name,event_name,arrival,departure,total_guests), agents(name,email,phone)")
    .eq("id", id).single();
  if (error) throw error;
  return data;
}

export async function createShareLink(quotationId, days = 30) {
  need();
  const { data, error } = await supabase.rpc("create_share_link", {
    p_quotation: quotationId, p_days: days,
  });
  if (error) throw error;
  return data; // plain token — shown once
}

export async function revokeShareLink(id) {
  need();
  const { error } = await supabase
    .from("share_links").update({ revoked_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

export async function getProposal(token) {
  need();
  const { data, error } = await supabase.rpc("get_proposal", { p_token: token });
  if (error) throw error;
  return data; // null => invalid/expired
}

/* ---------------- Notifications ---------------- */

export async function listNotifications() {
  need();
  const { data, error } = await supabase
    .from("notifications").select("*")
    .order("created_at", { ascending: false }).limit(30);
  if (error) throw error;
  return data || [];
}

export async function markNotificationRead(id) {
  need();
  await supabase.from("notifications")
    .update({ read_at: new Date().toISOString() }).eq("id", id);
}

/* ---------------- Admin: inventory & visibility ---------------- */

export async function saveGroup(row) {
  need();
  const { data, error } = row.id
    ? await supabase.from("inventory_groups").update(row).eq("id", row.id).select().single()
    : await supabase.from("inventory_groups").insert(row).select().single();
  if (error) throw error;
  return data;
}

export async function saveRate(groupId, priceMinor, basis = "night") {
  need();
  // one simple active base rate per group (older ones deactivated)
  await supabase.from("rate_cards").update({ active: false }).eq("group_id", groupId);
  const { error } = await supabase.from("rate_cards").insert({
    group_id: groupId, price_minor: priceMinor, basis, active: true,
  });
  if (error) throw error;
}

export async function ensureDefaultGroup(propertyId) {
  need();
  const { data, error } = await supabase.rpc("ensure_default_group", {
    p_property: propertyId,
  });
  if (error) throw error;
  return data;
}

export async function updatePropertyBookingSettings(propertyId, patch) {
  need();
  const { error } = await supabase.from("properties").update(patch).eq("id", propertyId);
  if (error) throw error;
}

/**
 * Property ids that the booking calendar says are taken between these dates.
 * Homes without bookable units are not listed (nothing is known about them: "to confirm").
 */
export async function takenProperties(checkIn, checkOut) {
  need();
  const known = new Set();
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabase.from("inventory_groups").select("id,property_id").eq("active", true).order("id").range(from, from + 999);
    if (error) throw error;
    (data || []).forEach((g) => known.add(g.property_id));
    if (!data || data.length < 1000) break;
  }
  if (!known.size) return known;
  const free = new Set((await findMatchingProperties(checkIn, checkOut)).map((r) => r.property_id));
  return new Set([...known].filter((id) => !free.has(id)));
}
