/**
 * Give every property a map point, once.
 * - Looks up each property's address with OpenStreetMap Nominatim (1 req/sec)
 * - Stores lat/lng in public.property_geo (run supabase/schema_map_fix20.sql first)
 * - Skips properties that already have a row, so it is safe to re-run after
 *   new properties are added. Addresses that cannot be placed are stored as
 *   'not_found' and listed at the end; fix the address and delete that row
 *   to try again.
 *
 * Run:
 *   set SUPABASE_URL=https://fdbpcguuuyszfsydgdhx.supabase.co
 *   set SUPABASE_SERVICE_ROLE_KEY=YOUR-KEY
 *   node scripts/geocode-properties.mjs
 */
const URL0 = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
if (!URL0 || !KEY) { console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first."); process.exit(1); }

const headers = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const get = async (p) => {
  const r = await fetch(`${URL0}/rest/v1/${p}`, { headers });
  if (!r.ok) throw new Error(`${p} → ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
};

// Davos / Prättigau area: keep results near the listings (rejects same-named streets elsewhere)
const VIEWBOX = "9.55,46.95,10.05,46.60"; // left,top,right,bottom
async function geocode(q) {
  const u = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ch&viewbox=${VIEWBOX}&bounded=1&q=${encodeURIComponent(q)}`;
  const r = await fetch(u, { headers: { "User-Agent": "rebook-map-points/1.0 (admin script)" } });
  if (!r.ok) return null;
  const j = await r.json();
  return Array.isArray(j) && j[0] ? { lat: +j[0].lat, lng: +j[0].lon } : null;
}

const props = await get("properties?select=id,title,address,location&archived_at=is.null&limit=5000");
const done = new Set((await get("property_geo?select=property_id&limit=5000")).map((r) => r.property_id));
const todo = props.filter((p) => !done.has(p.id));
console.log(`Properties: ${props.length} · already placed or tried: ${done.size} · to look up: ${todo.length}`);

const failed = [];
for (const p of todo) {
  // Try the full address first, then the address with the area, then the area alone is NOT used
  // (an area-only point would put many properties on one spot).
  const tries = [p.address, p.address && p.location ? `${p.address}, ${p.location}` : null]
    .filter(Boolean)
    .map((s) => (/switzerland|schweiz/i.test(s) ? s : `${s}, Switzerland`));
  let hit = null, used = tries[0] || null;
  for (const q of tries) {
    hit = await geocode(q);
    await sleep(1100);
    if (hit) { used = q; break; }
  }
  const row = hit
    ? { property_id: p.id, lat: hit.lat, lng: hit.lng, status: "ok", query: used }
    : { property_id: p.id, lat: null, lng: null, status: "not_found", query: used };
  const r = await fetch(`${URL0}/rest/v1/property_geo`, {
    method: "POST",
    headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(row),
  });
  if (!r.ok) { console.error(`  save failed for ${p.title}: ${r.status}`); continue; }
  if (hit) console.log(`  ✓ ${p.title}`);
  else { failed.push(p); console.log(`  ✗ ${p.title} — ${p.address || "(no address)"}`); }
}

console.log(`\nPlaced: ${todo.length - failed.length} · Could not place: ${failed.length}`);
for (const p of failed) console.log(`  - ${p.title} | ${p.address || "(no address)"} | ${p.location || ""}`);
