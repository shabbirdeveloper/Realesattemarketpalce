/** Small helpers shared by the tools of the assistant. */
import { checkDates } from "../../src/utils/planner.js";
import { isFree, pages } from "./catalog.js";

export class ToolError extends Error {}
export const fail = (t) => { throw new ToolError(t); };
export const ok = ({ data, error }) => { if (error) { console.error("[ai tool]", error.message); fail("The data could not be read."); } return data || []; };
export const money = (minor) => (minor == null ? null : Math.round(minor / 100));
export const day = (iso) => (iso ? String(iso).slice(0, 10).split("-").reverse().join(".") : "?");
export const WISHES = ["Parking", "Lift", "Wi-Fi", "Workspace", "Balcony", "Fireplace", "Dishwasher", "Washing machine", "Luxury", "Modern"];
export const DATE = { type: "string", format: "date", description: "YYYY-MM-DD" };
export const obj = (properties, required = []) => ({ type: "object", additionalProperties: false, properties, required });
export const PROPERTY = { type: "string", description: "id, slug or exact title of a property; empty for the property that is open on the screen" };

/** Properties that our booking calendar has taken on these dates (same rule as takenProperties in the browser). */
export async function taken(ctx, from, to) {
  const known = new Set((await pages((a, b) => ctx.sb.from("inventory_groups").select("id,property_id").eq("active", true).order("id").range(a, b))).map((g) => g.property_id));
  if (!known.size) return known;
  const free = new Set(ok(await ctx.sb.rpc("find_matching_properties", { p_in: from, p_out: to, p_guests: null, p_location: null })).map((r) => r.property_id));
  return new Set([...known].filter((id) => !free.has(id)));
}
export const dates = (ctx, a) => { if (!a.check_in && !a.check_out) return false; const e = checkDates(a.check_in, a.check_out, ctx.today); if (e) fail(e); return true; };
export const stateOn = (p, busy) => (!isFree(p) ? "not available" : busy?.has(p.id) ? "taken on these dates in our calendar" : "no conflict in our system; the owner still has to confirm");
export const openRole = (ctx) => ctx.role === "admin" || ctx.role === "agent" || fail("This is only for agents and the admin.");
