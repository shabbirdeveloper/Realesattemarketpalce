import { supabase, isSupabaseConfigured } from "../lib/supabase.js";

/* Status set by the admin (Available → Offered → Reserved → Sold out, or Book for next year)
   and the "Rare find" switch. Table: public.property_flags (supabase/schema_status_fix24.sql). */

export const NEXT_WEF = 2028;

export const SALE_STATUS = {
  available: { no: 1, label: "Available", text: "Free. No offer sent yet." },
  offered: { no: 2, label: "Offered", text: "Proposal or offer sent to the client. Non-binding, nothing committed." },
  reserved: { no: 3, label: "Reserved", text: "Client has committed. The reservation is the contract; payment still pending." },
  sold: { no: 4, label: "Sold out", text: "Payment received. Property is fully sold." },
  next: { no: 0, label: `Book for ${NEXT_WEF}`, text: `Open for booking for the ${NEXT_WEF} WEF.` },
};
export const ORDER = ["available", "offered", "reserved", "sold"];

/** The only moves allowed: one step forward or back, and in or out of "next". */
export function canMove(from, to) {
  if (from === to) return false;
  if (to === "next") return from === "available" || from === "sold";
  if (from === "next") return to === "available";
  return Math.abs(ORDER.indexOf(to) - ORDER.indexOf(from)) === 1;
}

const notSetUp = (e) => /property_flags|relation|schema cache/i.test(e?.message || "");

// fix29 adds the "notice" column; until it is run, statuses keep working without it
let hasNotice = true;
const noNotice = (e) => /notice/i.test(e?.message || "");
const cols = () => `property_id,sale_status,rare_find${hasNotice ? ",notice" : ""}`;
const flagOf = (r) => ({ status: r.sale_status, rare: !!r.rare_find, notice: r.notice || "" });

/** { [propertyId]: { status, rare, notice } } — empty if the SQL has not been run yet. */
export async function getPropertyFlags() {
  if (!isSupabaseConfigured) return {};
  const out = {};
  for (let from = 0; from < 20000; from += 1000) {
    const { data, error } = await supabase
      .from("property_flags")
      .select(cols())
      .order("property_id", { ascending: true })
      .range(from, from + 999);
    if (error) {
      if (hasNotice && noNotice(error)) { hasNotice = false; return getPropertyFlags(); }
      if (notSetUp(error)) return {};
      throw error;
    }
    for (const r of data || []) out[r.property_id] = flagOf(r);
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function upsert(propertyId, patch) {
  const { data, error } = await supabase
    .from("property_flags")
    .upsert({ property_id: propertyId, ...patch }, { onConflict: "property_id" })
    .select(cols())
    .single();
  if (error) {
    if (noNotice(error)) throw new Error("Run supabase/schema_offers_fix29.sql in the Supabase SQL Editor first.");
    if (notSetUp(error)) throw new Error("Run supabase/schema_status_fix24.sql in the Supabase SQL Editor first.");
    throw error;
  }
  return flagOf(data);
}

export const setSaleStatus = (propertyId, status) => upsert(propertyId, { sale_status: status });
export const setRareFind = (propertyId, on) => upsert(propertyId, { rare_find: !!on });
export const NOTICES = ["High in demand", "Asked by more than one client", "First right of refusal: 12 hours", "First right of refusal: 24 hours", "First right of refusal: 48 hours"];
export async function setNotice(propertyId, text) {
  if (!hasNotice) throw new Error("Run supabase/schema_offers_fix29.sql in the Supabase SQL Editor first, then reload.");
  return upsert(propertyId, { notice: String(text || "").trim().slice(0, 90) || null });
}
