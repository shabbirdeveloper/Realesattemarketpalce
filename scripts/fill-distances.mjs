/**
 * Fill missing Congress Center / Promenade distances for every property.
 * - Geocodes each property address (OpenStreetMap Nominatim, 1 req/sec)
 * - Computes straight-line distance to the Davos Congress Centre and the
 *   Promenade, rounds to 0.1 km, and inserts the nearby_places rows.
 * - Skips properties that already have the entry (safe to re-run).
 *
 * Run:
 *   set SUPABASE_URL=https://fdbpcguuuyszfsydgdhx.supabase.co
 *   set SUPABASE_SERVICE_ROLE_KEY=YOUR-KEY
 *   node scripts/fill-distances.mjs
 */
const URL0 = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
if (!URL0 || !KEY) { console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first."); process.exit(1); }

const CONGRESS = { lat: 46.79290, lon: 9.82594 };   // Davos Congress Centre, Talstrasse 49a
const PROMENADE = { lat: 46.79850, lon: 9.83440 };  // Promenade (mid), Davos

const sb = async (p, init = {}) => {
  const r = await fetch(`${URL0}/rest/v1/${p}`, {
    ...init,
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json", Prefer: "return=minimal", ...(init.headers || {}) },
  });
  if (!r.ok) throw new Error(`${p} → ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.headers.get("content-type")?.includes("json") && init.method !== "DELETE"
    ? r.json().catch(() => null) : null;
};

const km = (a, b) => {
  const R = 6371, dLat = (b.lat - a.lat) * Math.PI / 180, dLon = (b.lon - a.lon) * Math.PI / 180;
  const q = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(q), Math.sqrt(1 - q));
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function geocode(q) {
  const u = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ch&q=${encodeURIComponent(q)}`;
  const r = await fetch(u, { headers: { "User-Agent": "rebook-distance-fill/1.0 (admin script)" } });
  const j = await r.json();
  if (Array.isArray(j) && j[0]) return { lat: +j[0].lat, lon: +j[0].lon };
  return null;
}

// fetch all properties with their nearby places
const res = await fetch(`${URL0}/rest/v1/properties?select=id,title,address,location,nearby:nearby_places(id,type,name)&limit=2000`,
  { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
const props = await res.json();

const todo = props.filter((p) => {
  const n = (p.nearby || []).map((x) => `${x.type || ""} ${x.name || ""}`.toLowerCase());
  const hasC = n.some((x) => x.includes("congress"));
  const hasP = n.some((x) => x.includes("promenade"));
  return (!hasC || !hasP) && (p.address || p.location);
});
console.log(`Properties needing distances: ${todo.length}`);

let done = 0, fail = 0;
const cache = {};
for (const p of todo) {
  const n = (p.nearby || []).map((x) => `${x.type || ""} ${x.name || ""}`.toLowerCase());
  const hasC = n.some((x) => x.includes("congress"));
  const hasP = n.some((x) => x.includes("promenade"));
  const addr = (p.address || p.location || "").replace(/Apt\s*\d+,?\s*/i, "");
  try {
    let pt = cache[addr];
    if (pt === undefined) {
      pt = await geocode(addr);
      if (!pt && p.location) pt = await geocode(p.location + ", Switzerland");
      cache[addr] = pt;
      await sleep(1100); // Nominatim rate limit
    }
    if (!pt) { fail++; console.log(`  ? no geocode: ${p.title} (${addr})`); continue; }
    const rows = [];
    if (!hasC) rows.push({ property_id: p.id, type: "Landmark", name: "Congress Center",
      distance: `${Math.max(0.1, km(pt, CONGRESS)).toFixed(1)} km`, sort_order: 90 });
    if (!hasP) rows.push({ property_id: p.id, type: "Landmark", name: "Promenade",
      distance: `${Math.max(0.1, km(pt, PROMENADE)).toFixed(1)} km`, sort_order: 91 });
    if (rows.length) await sb("nearby_places", { method: "POST", body: JSON.stringify(rows) });
    done++;
    if (done % 10 === 0) console.log(`progress: ${done}/${todo.length}`);
  } catch (e) { fail++; console.log(`  ! ${p.title}: ${e.message}`); }
}
console.log(`Done. filled ${done}, failed ${fail}.`);
