/**
 * Import the 19 "EW" (Edelweiss) properties extracted from the uploaded PDFs.
 *
 * - Uploads every photo in scripts/ew-import/<dir>/ to Cloudinary
 *   (unsigned preset — no secret needed).
 * - Creates/updates each property in Supabase by slug (idempotent:
 *   re-running replaces images/places, never duplicates).
 *
 * Run from the project root:
 *   set SUPABASE_URL=https://YOUR-PROJECT.supabase.co
 *   set SUPABASE_SERVICE_ROLE_KEY=YOUR-SERVICE-ROLE-KEY
 *   node scripts/import-ew-properties.mjs
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CLOUD_NAME = "lwxckorb";
const UPLOAD_PRESET = "swisproperty";

const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
if (!SUPABASE_URL || !KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.");
  process.exit(1);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const base = path.join(here, "ew-import");
const data = ["data.json", "data2.json", "data3.json"].flatMap((f) => {
  try { return JSON.parse(readFileSync(path.join(base, f), "utf8")); }
  catch { return []; }
});

const sb = async (p, init = {}) => {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${p}`, {
    ...init,
    headers: {
      apikey: KEY, Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json", Prefer: "return=representation",
      ...(init.headers || {}),
    },
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${p} → ${r.status}: ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
};

// Signed upload when CLOUDINARY_URL is set (cloudinary://key:secret@cloud),
// otherwise falls back to the unsigned preset.
import { createHash } from "node:crypto";
const CLD = (() => {
  const m = (process.env.CLOUDINARY_URL || "").match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
  return m ? { key: m[1], secret: m[2], cloud: m[3] } : null;
})();

async function uploadImage(file) {
  const fd = new FormData();
  fd.append("file", new Blob([readFileSync(file)], { type: "image/jpeg" }));
  const folder = "swissproperty/ew";
  let cloud = CLOUD_NAME;
  if (CLD) {
    cloud = CLD.cloud;
    const ts = Math.floor(Date.now() / 1000);
    const sig = createHash("sha1").update(`folder=${folder}&timestamp=${ts}${CLD.secret}`).digest("hex");
    fd.append("api_key", CLD.key);
    fd.append("timestamp", String(ts));
    fd.append("folder", folder);
    fd.append("signature", sig);
  } else {
    fd.append("upload_preset", UPLOAD_PRESET);
    fd.append("folder", folder);
  }
  const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body: fd });
  const j = await r.json();
  if (!j.secure_url) throw new Error("Cloudinary: " + JSON.stringify(j).slice(0, 200));
  return j.secure_url;
}

const slugify = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

for (const p of data) {
  // "ew-" prefix keeps these fully separate from any existing listing
  // (the site already has e.g. apartment-paludastrasse / P0086).
  const slug = "ew-" + slugify(p.title);
  const dir = path.join(base, p.dir);
  const files = readdirSync(dir).filter((f) => f.startsWith("img")).sort();
  console.log(`\n${p.code} ${p.title} — ${files.length} photos`);

  // 1) photos → Cloudinary
  const urls = [];
  for (const f of files) {
    try { urls.push(await uploadImage(path.join(dir, f))); process.stdout.write("."); }
    catch (e) { console.warn(`\n  skip ${f}: ${e.message}`); }
  }

  // 2) property row (upsert by slug)
  const row = {
    slug, title: p.title, location: p.location, address: p.address,
    price: "On Request", numeric_price: 0,
    property_type: p.type, status: "For Rent", availability: "Available",
    short_description: p.desc || `${p.title} — ${p.bedrooms} bedroom ${p.type.toLowerCase()} in ${p.location}, ${p.km} km from the Congress Centre.`,
    full_description: [p.desc, ...(p.highlights || [])].filter(Boolean).join("\n"),
    bedrooms: p.bedrooms, bathrooms: p.bathrooms, max_guests: p.guests,
    size: p.sizeM2 ? `${p.sizeM2} m²` : "", numeric_size: p.sizeM2 || 0,
    distance_from_city_center: `${p.km} km`, numeric_distance: p.km,
    parking: (p.highlights || []).some((h) => /parking|garage/i.test(h)) ? "Yes" : "",
    furnished: "Yes", featured: false, heating: "",
    property_code: p.code, amenities: [], highlights: p.highlights || [],
  };
  const existing = await sb(`properties?slug=eq.${slug}&select=id`);
  let id;
  if (existing.length) {
    id = existing[0].id;
    await sb(`properties?id=eq.${id}`, { method: "PATCH", body: JSON.stringify(row) });
  } else {
    id = (await sb("properties", { method: "POST", body: JSON.stringify(row) }))[0].id;
  }

  // 3) children (replace)
  await sb(`property_images?property_id=eq.${id}`, { method: "DELETE" });
  await sb(`nearby_places?property_id=eq.${id}`, { method: "DELETE" });
  if (urls.length) {
    await sb("property_images", {
      method: "POST",
      body: JSON.stringify(urls.map((url, i) => ({ property_id: id, url, sort_order: i }))),
    });
  }
  await sb("nearby_places", {
    method: "POST",
    body: JSON.stringify([{ property_id: id, type: "Landmark", name: "Congress Center", distance: `${p.km} km`, sort_order: 0 }]),
  });
  console.log(`  ✓ saved (${urls.length} photos)`);
}
console.log("\nAll done.");
