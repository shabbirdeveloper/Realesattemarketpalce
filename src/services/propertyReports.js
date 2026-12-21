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

/** Every photo of one property (url + label), in gallery order. */
export async function getPropertyPhotos(propertyId) {
  const { data, error } = await supabase
    .from("property_images")
    .select("id,url,label,sort_order")
    .eq("property_id", propertyId)
    .order("sort_order", { ascending: true })
    .limit(200);
  if (error) throw error;
  return (data || []).map((r) => ({ id: r.id, url: r.url, label: r.label || "" }));
}

/* ---- admin: fix photos straight from the report sheet ---- */
const touch = (propertyId) =>
  supabase.from("properties").update({ updated_at: new Date().toISOString() }).eq("id", propertyId).then(() => {}, () => {});

/** Admin: delete these photos (by row id). */
export async function deletePropertyPhotos(propertyId, ids) {
  if (!ids.length) return;
  const { error } = await supabase.from("property_images").delete().eq("property_id", propertyId).in("id", ids);
  if (error) throw error;
  await touch(propertyId);
}

/** Admin: put a new picture in place of one photo (same place in the gallery, same label). */
export async function replacePropertyPhoto(propertyId, imageId, file) {
  const { uploadPhoto } = await import("./imageStorage.js");
  const url = await uploadPhoto(file, `properties/${propertyId}`);
  const { error } = await supabase.from("property_images").update({ url }).eq("id", imageId).eq("property_id", propertyId);
  if (error) throw error;
  // photo search: forget the old fingerprint, make the new one (ignored if photo search is not set up)
  await supabase.from("property_images").update({ phash: null }).eq("id", imageId).then(() => {}, () => {});
  import("../utils/photoHash.js").then((m) => m.fillMissingHashes({ propertyId })).catch(() => {});
  await touch(propertyId);
  return url;
}

/** The signed-in user's own open reports about one property. */
export async function getMyOpenReports(propertyId) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from("property_reports")
    .select("id,message,status")
    .eq("property_id", propertyId)
    .eq("reporter_id", user.id)
    .in("status", ["open", "in_progress"])
    .limit(20);
  if (error) return [];
  return data || [];
}

/** First photo of each property → { [propertyId]: url }. */
export async function getCoverPhotos(ids) {
  const out = {};
  const list = [...new Set(ids.filter(Boolean))];
  for (let i = 0; i < list.length; i += 20) {
    const { data } = await supabase
      .from("property_images")
      .select("property_id,url,sort_order")
      .in("property_id", list.slice(i, i + 20))
      .order("sort_order", { ascending: true })
      .limit(1000);
    for (const r of data || []) if (!out[r.property_id]) out[r.property_id] = r.url;
  }
  return out;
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
