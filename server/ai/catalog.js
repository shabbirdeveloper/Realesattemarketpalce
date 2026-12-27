/**
 * The properties this person may see, read with the person's own login (row-level security),
 * in the shape the shared rules (planner.js, homes.js, clientRequest.js) expect.
 * Kept for two minutes per person, so a conversation does not read everything again and again.
 */
import { bathText, ensuiteOf, floorFact, roomsOfRow } from "../../src/utils/rooms.js";
import { priceParts, congressKm, walkMin, carMin, hasLift, hasParking, townOf, isFree, isStudio, rentOf, sizeCode, WEEK } from "../../src/utils/homes.js";

const COLS = "id,slug,title,location,address,price,numeric_price,property_type,short_description,bedrooms,bathrooms,max_guests,size,distance_from_city_center,parking,visible_agents,archived_at,created_at,vendor_code,property_code,amenities,highlights,nearby:nearby_places(type,name,distance)";
const ROOMS = ",floor_number,number_of_floors,ensuite_bathrooms"; // schema_rooms_fix34.sql; works without it too
const cache = new Map();

export async function pages(make, max = 20000) {
  const all = [];
  for (let from = 0; from < max; from += 1000) {
    const { data, error } = await make(from, from + 999);
    if (error) throw new Error(error.message);
    all.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return all;
}

/** Same rule as the website: hidden and archived properties are only for the admin; a restricted agent sees exactly the assigned ones. */
export async function loadCatalog(sb, userId, role, now = Date.now()) {
  const hit = cache.get(userId);
  if (hit && now - hit.at < 120000) return hit.list;
  const [rows, stages, flags, restricted] = await Promise.all([
    pages((a, b) => sb.from("properties").select(COLS + ROOMS).order("id").range(a, b)).catch((e) => { if (!/floor_number|number_of_floors|ensuite/.test(e.message)) throw e; return pages((a, b) => sb.from("properties").select(COLS).order("id").range(a, b)); }),
    sb.rpc("property_stages").then((r) => r.data || [], () => []),
    pages((a, b) => sb.from("property_flags").select("property_id,sale_status").order("property_id").range(a, b)).catch(() => []),
    role === "admin" ? false : sb.from("agents").select("restricted").eq("user_id", userId).limit(1).then((r) => !!r.data?.[0]?.restricted),
  ]);
  const stage = Object.fromEntries(stages.map((r) => [r.property_id, r.stage])), sale = Object.fromEntries(flags.map((r) => [r.property_id, r.sale_status]));
  const list = rows.filter((r) => role === "admin" || restricted || (r.visible_agents !== false && !r.archived_at)).map((r) => ({
    id: r.id, slug: r.slug, title: r.title, location: r.location, address: r.address, price: r.price, numericPrice: r.numeric_price, propertyType: r.property_type, shortDescription: r.short_description,
    bedrooms: r.bedrooms, bathrooms: r.bathrooms, maxGuests: r.max_guests, size: r.size, distanceFromCityCenter: r.distance_from_city_center, parking: r.parking, ...roomsOfRow(r),
    visibleAgents: restricted || (r.visible_agents ?? true), archivedAt: r.archived_at, amenities: r.amenities || [], highlights: r.highlights || [], nearbyPlaces: r.nearby || [], createdAt: r.created_at || "", ...(role === "admin" ? { vendorCode: r.vendor_code || "", propertyCode: r.property_code || "" } : {}),
    stage: sale[r.id] && sale[r.id] !== "available" ? sale[r.id] : stage[r.id] || "available",
  }));
  if (cache.size > 200) cache.clear();
  cache.set(userId, { at: now, list });
  return list;
}
export const forgetCatalog = () => cache.clear();

export const STAGE = { available: "available", high_demand: "available, asked by several clients", offered: "offered to a client, still possible", reserved: "reserved", booked: "booked", sold: "sold out", next: "only for the next year" };

/** What the model may know about a property. The street address stays inside; the owner code only for the admin. */
export function facts(p, full = false, admin = false) {
  const km = congressKm(p), q = priceParts(p);
  const o = {
    id: p.id, title: p.title, link: `/property/${p.slug}`, place: townOf(p), type: p.propertyType || null, size: sizeCode(p) || null, bedrooms: isStudio(p) ? "studio" : p.bedrooms || null, bathrooms: p.bathrooms || null, max_guests: p.maxGuests || null,
    list_price_chf: rentOf(p), list_price_is_for: `7 nights, ${WEEK.from} to ${WEEK.to}, without VAT and deposit`, status: STAGE[p.stage] || p.stage, congress_km: km, walk_minutes_estimate: km == null ? null : walkMin(km),
  };
  if (admin && p.vendorCode) o.vendor_code = p.vendorCode;
  if (full) Object.assign(o, { nearby: p.nearbyPlaces.slice(0, 15).map((n) => `${n.name || n.type}: ${n.distance}`), vat_chf: q?.vat ?? null, refundable_deposit_chf: q?.dep ?? null, total_with_vat_and_deposit_chf: q?.total ?? null, drive_minutes_estimate: km == null ? null : carMin(km), area: p.size || null, bathrooms_text: bathText(p) || null, ensuite_bathrooms: ensuiteOf(p), floor: floorFact(p) ? `${floorFact(p).label}: ${floorFact(p).value}` : null, lift: hasLift(p), parking: hasParking(p), amenities: p.amenities.slice(0, 40), highlights: p.highlights.slice(0, 12), description: String(p.shortDescription || "").slice(0, 900) }, admin ? { shown_to_agents: p.visibleAgents, archived: !!p.archivedAt, added: String(p.createdAt).slice(0, 10) } : {});
  return o;
}
/** by id, slug or exact title; "" → the property that is open on the screen */
export function findProperty(list, ref, page) {
  const s = String(ref || "").trim().toLowerCase();
  if (!s || s === "current" || s === "this") return page?.type === "property" ? list.find((p) => p.slug === page.id) || null : null;
  const exact = list.find((p) => p.id === s) || list.find((p) => String(p.slug).toLowerCase() === s) || list.find((p) => String(p.title).trim().toLowerCase() === s);
  if (exact) return exact;
  const code = list.filter((p) => p.vendorCode?.toLowerCase() === s || p.propertyCode?.toLowerCase() === s); if (code.length === 1) return code[0];
  const part = list.filter((p) => String(p.title).toLowerCase().includes(s));
  return part.length === 1 ? part[0] : null;
}
export { isFree };
