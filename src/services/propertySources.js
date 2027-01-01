/** Reference link, company and owner of the properties. The database answers only the admin. */
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import { toSource, toSourceRow } from "../utils/propertySource.js";

const COLS = "property_id,reference_link,company_name,owner_name", PAGE = 1000;
const noTable = (e) => /property_sources/.test(e?.message || "") && /does not exist|schema cache|could not find/i.test(e.message);
/** Map of property id → source. null: the table does not exist yet (fix36 has not been run). */
export async function listSources() {
  if (!isSupabaseConfigured) return new Map();
  const all = new Map();
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from("property_sources").select(COLS).order("property_id").range(from, from + PAGE - 1);
    if (error) { if (noTable(error)) return null; throw error; }
    data.forEach((r) => all.set(r.property_id, toSource(r)));
    if (data.length < PAGE) return all;
  }
}
export async function saveSource(propertyId, source) {
  const { error } = await supabase.from("property_sources").upsert(toSourceRow(propertyId, source), { onConflict: "property_id" });
  if (error) throw new Error(noTable(error) ? "Run supabase/schema_source_fix36.sql once in the Supabase SQL Editor first." : "Reference link, company and owner could not be saved.");
}
