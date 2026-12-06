import { supabase } from "../lib/supabase.js";

export const REPORT_STATUS = {
  open: { label: "Open", cls: "bg-red-50 text-red-700" },
  in_progress: { label: "In progress", cls: "bg-amber-50 text-amber-700" },
  resolved: { label: "Resolved", cls: "bg-emerald-50 text-emerald-700" },
  dismissed: { label: "Dismissed", cls: "bg-charcoal/[0.06] text-charcoal/60" },
};

/** Send a report about one property (signed-in users only). */
export async function sendPropertyReport({ propertyId, message, reporterName, reporterEmail, reporterRole }) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Please sign in to send a report.");
  const { error } = await supabase.from("property_reports").insert({
    property_id: propertyId,
    reporter_id: user.id,
    reporter_name: reporterName || null,
    reporter_email: reporterEmail || user.email || null,
    reporter_role: reporterRole || null,
    message: message.trim(),
  });
  if (error) {
    if (/relation .*property_reports.* does not exist|schema cache/i.test(error.message)) {
      throw new Error("Reports are not set up yet — run schema_reports_fix20.sql in Supabase.");
    }
    throw error;
  }
}

/** Admin: every report, newest first, with its property. */
export async function listPropertyReports() {
  const { data, error } = await supabase
    .from("property_reports")
    .select("*, property:properties(id,title,slug,vendor_code,location)")
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw error;
  return data || [];
}

export async function updatePropertyReport(id, patch) {
  const { data, error } = await supabase
    .from("property_reports")
    .update(patch)
    .eq("id", id)
    .select("*, property:properties(id,title,slug,vendor_code,location)")
    .single();
  if (error) throw error;
  return data;
}

export async function deletePropertyReport(id) {
  const { error } = await supabase.from("property_reports").delete().eq("id", id);
  if (error) throw error;
}
