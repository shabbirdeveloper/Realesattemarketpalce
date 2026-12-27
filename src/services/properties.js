import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import { checkEnsuite, checkFloor, checkFloors, floorKind, roomError, roomsOfRow } from "../utils/rooms.js";
import {
  sampleProperties,
  getAllAgents as sampleAgents,
} from "../data/sampleProperties.js";

/**
 * Property data access.
 *
 * Reads come back in the SAME shape the UI already expects (camelCase, nested
 * agent, gallery as { url, label }, nearbyPlaces, etc.) so no component needs
 * to change. When Supabase isn't configured, everything falls back to the
 * local sample data.
 */

const SELECT = `
  *,
  agent:agents!properties_agent_id_fkey(*),
  images:property_images(*),
  nearby:nearby_places(*)
`;

function normalize(row) {
  const images = [...(row.images || [])].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
  );
  const nearby = [...(row.nearby || [])].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
  );
  const a = row.agent || {};

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    location: row.location,
    address: row.address,
    price: row.price,
    numericPrice: row.numeric_price,
    propertyType: row.property_type,
    status: row.status,
    availability: row.availability,
    shortDescription: row.short_description,
    fullDescription: row.full_description,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    maxGuests: row.max_guests ?? null,
    size: row.size,
    numericSize: row.numeric_size,
    distanceFromCityCenter: row.distance_from_city_center,
    numericDistance: row.numeric_distance,
    parking: row.parking,
    furnished: row.furnished,
    featured: row.featured,
    yearBuilt: row.year_built,
    floor: row.floor,
    totalFloors: row.total_floors,
    floorNumber: row.floor_number ?? null,
    numberOfFloors: row.number_of_floors ?? null,
    ensuiteBathrooms: row.ensuite_bathrooms ?? null,
    heating: row.heating,
    agentId: row.agent_id || null,
    mapImage: row.map_image || "",
    // Booking platform fields (default-safe if columns don't exist yet)
    visiblePublic: row.visible_public ?? true,
    visibleAgents: row.visible_agents ?? true,
    pricePublic: row.price_public ?? true,
    bookingMode: row.booking_mode || "enquiry",
    archivedAt: row.archived_at || null,
    propertyCode: row.property_code || null,
    vendorCode: row.vendor_code || null,
    amenities: row.amenities || [],
    highlights: row.highlights || [],
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || row.created_at || null,
    gallery: images.map((i) => ({ url: i.url, label: i.label || "" })),
    nearbyPlaces: nearby.map((n) => ({
      type: n.type,
      name: n.name,
      distance: n.distance,
    })),
    agentUserId: a.user_id || null,
    agent: {
      name: a.name || "Rebook Advisor",
      designation: a.designation || "Property Advisor",
      phone: a.phone || "+41 44 123 45 67",
      whatsapp: a.whatsapp || "+41791234567",
      email: a.email || "hello@rebook.ch",
      rating: a.rating ?? 5.0,
      reviews: a.reviews ?? 0,
      avatar: a.avatar || "",
    },
  };
}

/* Floor, number of floors, en-suite (supabase/schema_rooms_fix34.sql). Until that SQL is run everything works without them. */
let hasRooms = true;
const ROOM_COLS = "floor_number,number_of_floors,ensuite_bathrooms";
const noRooms = (e) => /floor_number|number_of_floors|ensuite_bathrooms/.test(e?.message || "") && !/check constraint/i.test(e?.message || "");
const RUN34 = "Floor and En-suite cannot be saved yet: run supabase/schema_rooms_fix34.sql in the Supabase SQL Editor first.";
const orNull = (v) => (v === "" || v == null ? null : Number(v));
/** The three fields of a form, checked. Only the field that fits the type is taken from the form; the other one stays as it was. */
function roomRow(input) {
  const kind = floorKind(input.propertyType), bad = checkEnsuite(input.ensuiteBathrooms, input.bathrooms) || (kind === "floor" ? checkFloor(input.floorNumber) : kind === "floors" ? checkFloors(input.numberOfFloors) : "");
  if (bad) throw new Error(bad);
  const row = { ensuite_bathrooms: orNull(input.ensuiteBathrooms), ...(kind === "floor" ? { floor_number: orNull(input.floorNumber) } : kind === "floors" ? { number_of_floors: orNull(input.numberOfFloors) } : {}) };
  if (hasRooms) return row;
  if (Object.values(row).some((v) => v !== null)) throw new Error(RUN34);
  return {};
}
const nicer = (e) => { const t = noRooms(e) ? RUN34 : roomError(e?.message); return t ? new Error(t) : e; };

/** Convert a UI/admin input object into the DB column shape. */
function toRow(input) {
  return {
    ...roomRow(input),
    slug: input.slug,
    title: input.title,
    location: input.location,
    address: input.address,
    price: input.price,
    numeric_price: Number(input.numericPrice) || 0,
    property_type: input.propertyType,
    status: input.status,
    availability: input.availability,
    short_description: input.shortDescription,
    full_description: input.fullDescription,
    bedrooms: Number(input.bedrooms) || 0,
    bathrooms: Number(input.bathrooms) || 0,
    max_guests: input.maxGuests ? Number(input.maxGuests) : null,
    size: input.size,
    numeric_size: Number(input.numericSize) || 0,
    distance_from_city_center: input.distanceFromCityCenter,
    numeric_distance: Number(input.numericDistance) || 0,
    parking: input.parking,
    furnished: input.furnished,
    featured: !!input.featured,
    year_built: input.yearBuilt ? Number(input.yearBuilt) : null,
    floor: input.floor === "" || input.floor == null ? null : Number(input.floor),
    total_floors: input.totalFloors ? Number(input.totalFloors) : null,
    heating: input.heating,
    map_image: input.mapImage || null,
    property_code: input.propertyCode || null,
    vendor_code: input.vendorCode || null,
    amenities: input.amenities || [],
    highlights: input.highlights || [],
    agent_id: input.agentId || null,
  };
}

// ---------------- READS ----------------

// Slim column list for catalog views — skips full_description (the single
// heaviest field) and pulls only the FIRST photo per property instead of
// all ~5,000 image rows. The detail page still loads everything via
// getPropertyBySlug.
const LIST = `
  id,slug,title,location,address,price,numeric_price,property_type,status,
  availability,short_description,bedrooms,bathrooms,max_guests,size,
  numeric_size,distance_from_city_center,numeric_distance,parking,furnished,
  featured,year_built,floor,total_floors,heating,agent_id,map_image,
  visible_public,visible_agents,price_public,booking_mode,archived_at,
  property_code,vendor_code,amenities,highlights,created_at,updated_at,@ROOMS@
  agent:agents!properties_agent_id_fkey(id,name,designation,phone,whatsapp,email,avatar,rating,reviews),
  images:property_images(url,label,sort_order),
  nearby:nearby_places(type,name,distance,sort_order)
`;
const listSelect = () => LIST.replace("@ROOMS@", hasRooms ? `${ROOM_COLS},` : "");

/** IDs of properties reserved/booked by 2+ different agents ("High Demand"). */
export async function getHighDemandIds() {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase.rpc("high_demand_properties");
  if (error) return []; // SQL not run yet → simply no badges
  return (data || []).map((r) => (typeof r === "string" ? r : r.high_demand_properties ?? r.id ?? r));
}

/** Live status per property: { [id]: "high_demand" | "offered" | "booked" } (others = available). */
export async function getPropertyStages() {
  if (!isSupabaseConfigured) return {};
  const { data, error } = await supabase.rpc("property_stages");
  if (error) return {}; // SQL not run yet → everything shows Available
  return Object.fromEntries((data || []).map((r) => [r.property_id, r.stage]));
}

// Supabase returns at most 1000 rows per request → fetch the catalog in pages.
const PAGE = 1000;

export async function getAllProperties() {
  if (!isSupabaseConfigured) return sampleProperties;
  const page = (from) =>
    supabase
      .from("properties")
      .select(listSelect())
      .order("created_at", { ascending: false })
      .order("id", { ascending: true }) // stable order so pages never overlap / skip
      .order("sort_order", { foreignTable: "property_images", ascending: true })
      .limit(1, { foreignTable: "property_images" })
      .range(from, from + PAGE - 1);

  const all = [];
  for (let from = 0; ; from += PAGE) {
    let { data, error } = await page(from);
    if (error && hasRooms && noRooms(error)) { hasRooms = false; ({ data, error } = await page(from)); }
    if (error) throw error;
    all.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return all.map(normalize);
}

/** { [id]: { propertyType, bathrooms, floorNumber, numberOfFloors, ensuiteBathrooms } } for pages with their own small query. {} until fix34 is run. */
export async function getRooms(ids) {
  if (!isSupabaseConfigured || !hasRooms || !ids?.length) return {};
  const { data, error } = await supabase.from("properties").select(`id,property_type,bathrooms,${ROOM_COLS}`).in("id", ids);
  if (error) { if (noRooms(error)) hasRooms = false; return {}; }
  return Object.fromEntries((data || []).map((r) => [r.id, roomsOfRow(r)]));
}

export async function getPropertyBySlug(slug) {
  if (!isSupabaseConfigured) {
    return sampleProperties.find((p) => p.slug === slug) || null;
  }
  // limit(1) instead of maybeSingle(): two listings with the same slug
  // (imports) must still open, not fail with "multiple rows".
  const run = (select) =>
    supabase
      .from("properties")
      .select(select)
      .eq("slug", slug)
      .order("created_at", { ascending: false })
      .limit(1);
  let { data, error } = await run(SELECT);
  if (error) {
    // the full record failed (slow / blocked column) → open the page with the lighter column list
    console.error("[property] full load failed:", error.message || error);
    let light = await run(listSelect());
    if (light.error && hasRooms && noRooms(light.error)) { hasRooms = false; light = await run(listSelect()); }
    if (light.error) throw error;
    data = light.data;
  }
  return data?.[0] ? normalize(data[0]) : null;
}

export async function getFeaturedProperties(limit = 6) {
  const all = await getAllProperties();
  return all.filter((p) => p.featured).slice(0, limit);
}

/** Listings belonging to one agent (by agent id). */
export async function getMyProperties(agentId) {
  if (!agentId) return [];
  const all = await getAllProperties();
  return all.filter((p) => p.agentId === agentId);
}

// ---------------- WRITES (admin) ----------------

async function replaceChildren(propertyId, gallery = [], nearbyPlaces = []) {
  // keep photo fingerprints of photos that stay (no need to compute them again)
  const known = {};
  const { data: old, error: oldErr } = await supabase
    .from("property_images").select("url,phash").eq("property_id", propertyId);
  const hasHashCol = !oldErr;
  (old || []).forEach((r) => { if (r.phash != null) known[r.url] = r.phash; });

  await supabase.from("property_images").delete().eq("property_id", propertyId);
  await supabase.from("nearby_places").delete().eq("property_id", propertyId);

  const images = gallery
    .filter((g) => (typeof g === "string" ? g : g.url))
    .map((g, i) => {
      const url = typeof g === "string" ? g : g.url;
      return {
        property_id: propertyId,
        url,
        label: typeof g === "string" ? null : g.label || null,
        sort_order: i,
        ...(hasHashCol && known[url] != null ? { phash: known[url] } : {}),
      };
    });
  if (images.length) await supabase.from("property_images").insert(images);

  // new photos → fingerprint them in the background (photo search)
  if (hasHashCol) {
    import("../utils/photoHash.js")
      .then(({ fillMissingHashes }) => fillMissingHashes({ propertyId }))
      .catch(() => { /* photo search not set up yet — fine */ });
  }

  const places = (nearbyPlaces || [])
    .filter((n) => n.name)
    .map((n, i) => ({
      property_id: propertyId,
      type: n.type,
      name: n.name,
      distance: n.distance,
      sort_order: i,
    }));
  if (places.length) await supabase.from("nearby_places").insert(places);
}

export async function createProperty(input) {
  const { data, error } = await supabase
    .from("properties")
    .insert(toRow(input))
    .select()
    .single();
  if (error) throw nicer(error);
  await replaceChildren(data.id, input.gallery, input.nearbyPlaces);
  return data.id;
}

export async function updateProperty(id, input) {
  const { error } = await supabase
    .from("properties")
    .update(toRow(input))
    .eq("id", id);
  if (error) throw nicer(error);
  await replaceChildren(id, input.gallery, input.nearbyPlaces);
  return id;
}

/* Fields that can be edited in place on the property page: UI name → column */
const INLINE = {
  title: "title", address: "address", location: "location", propertyType: "property_type", price: "price", numericPrice: "numeric_price",
  bedrooms: "bedrooms", bathrooms: "bathrooms", maxGuests: "max_guests", size: "size", numericSize: "numeric_size", parking: "parking", furnished: "furnished",
  floor: "floor", heating: "heating", yearBuilt: "year_built", shortDescription: "short_description", fullDescription: "full_description",
  floorNumber: "floor_number", numberOfFloors: "number_of_floors", ensuiteBathrooms: "ensuite_bathrooms",
  highlights: "highlights", amenities: "amenities", vendorCode: "vendor_code", propertyCode: "property_code", featured: "featured",
};
/**
 * Save only the changed fields of a property. places: { congress: "1.2 km", promenade: "0.8 km" } (only the changed ones).
 * The database checks the permission (row-level security); the change is written to the audit log (schema_inline_fix30.sql).
 */
export async function savePropertyFields(id, changes, places = {}) {
  if (!isSupabaseConfigured) throw new Error("Connect Supabase (.env) to save changes.");
  const row = {};
  for (const [k, v] of Object.entries(changes)) if (INLINE[k]) row[INLINE[k]] = v;
  if (Object.keys(row).length) {
    const { data, error } = await supabase.from("properties").update(row).eq("id", id).select("id");
    if (error) throw nicer(error);
    if (!data?.length) throw new Error("You are not allowed to change this property.");
  }
  const NAMES = { congress: "Congress Centre", promenade: "Promenade 63" };
  for (const [key, distance] of Object.entries(places)) {
    const { data: found, error } = await supabase.from("nearby_places").select("id,type,name").eq("property_id", id);
    if (error) throw error;
    const hit = (found || []).find((n) => `${n.type || ""} ${n.name || ""}`.toLowerCase().includes(key));
    const r = hit
      ? distance ? await supabase.from("nearby_places").update({ distance }).eq("id", hit.id) : await supabase.from("nearby_places").delete().eq("id", hit.id)
      : distance ? await supabase.from("nearby_places").insert({ property_id: id, type: "Landmark", name: NAMES[key], distance, sort_order: key === "congress" ? 0 : 1 }) : {};
    if (r.error) throw r.error;
  }
}

export async function deleteProperty(id) {
  const { error } = await supabase.from("properties").delete().eq("id", id);
  if (error) throw error;
}

/** Upload a photo to Supabase Storage (three sizes) and return its URL. */
export async function uploadImage(file, folder = "props") {
  const { uploadImageSet } = await import("../utils/imageStore.js");
  return uploadImageSet(file, folder);
}

// Re-export sample agents shape for fallback consumers.
export { sampleAgents };
