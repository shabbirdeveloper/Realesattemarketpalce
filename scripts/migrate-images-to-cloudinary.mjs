/**
 * One-time migration: copy every property image from Supabase Storage
 * to Cloudinary and update property_images.url in the database.
 *
 * Run locally (Node 18+). Secrets stay on your machine:
 *
 *   set SUPABASE_URL=https://YOUR-PROJECT.supabase.co
 *   set SUPABASE_SECRET_KEY=sb_secret_...   (Supabase → Settings → API Keys)
 *   set CLOUDINARY_URL=cloudinary://API_KEY:API_SECRET@lwxckorb
 *   node scripts/migrate-images-to-cloudinary.mjs
 *
 * Safe to re-run: rows already on res.cloudinary.com are skipped.
 */
import crypto from "node:crypto";

const SUPABASE_URL = process.env.SUPABASE_URL;
// new Supabase keys (sb_secret_…) or the old service_role JWT
const SERVICE_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const CLD = process.env.CLOUDINARY_URL; // cloudinary://key:secret@cloud

if (!SUPABASE_URL || !SERVICE_KEY || !CLD) {
  console.error("Missing env. Set SUPABASE_URL, SUPABASE_SECRET_KEY (sb_secret_…), CLOUDINARY_URL first.");
  process.exit(1);
}
const m = CLD.match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
if (!m) { console.error("CLOUDINARY_URL format wrong."); process.exit(1); }
const [, API_KEY, API_SECRET, CLOUD] = m;

const sb = (path, opts = {}) =>
  fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...opts,
    headers: {
      apikey: SERVICE_KEY,
      // old JWT keys go in Authorization too; new sb_secret_ keys only in apikey
      ...(SERVICE_KEY.startsWith("eyJ") ? { Authorization: `Bearer ${SERVICE_KEY}` } : {}),
      "Content-Type": "application/json",
      Prefer: "return=minimal",
      ...(opts.headers || {}),
    },
  });

async function uploadRemote(url) {
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = "swissproperty";
  const toSign = `folder=${folder}&timestamp=${timestamp}${API_SECRET}`;
  const signature = crypto.createHash("sha1").update(toSign).digest("hex");

  const fd = new FormData();
  fd.append("file", url);           // Cloudinary fetches the remote file itself
  fd.append("api_key", API_KEY);
  fd.append("timestamp", String(timestamp));
  fd.append("folder", folder);
  fd.append("signature", signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, {
    method: "POST", body: fd,
  });
  const json = await res.json();
  if (!res.ok || !json.secure_url) throw new Error(json?.error?.message || `upload failed (${res.status})`);
  return json.secure_url;
}

async function main() {
  // fetch all non-cloudinary image rows (paged)
  let rows = [];
  for (let from = 0; ; from += 1000) {
    const r = await sb(
      `property_images?select=id,url&url=not.ilike.*res.cloudinary.com*&order=id&offset=${from}&limit=1000`,
      { headers: { Prefer: "count=exact" } }
    );
    const batch = await r.json();
    if (!Array.isArray(batch)) { console.error("Fetch error:", batch); process.exit(1); }
    rows = rows.concat(batch);
    if (batch.length < 1000) break;
  }
  console.log(`To migrate: ${rows.length} images`);

  let ok = 0, fail = 0;
  const CONC = 5;
  for (let i = 0; i < rows.length; i += CONC) {
    await Promise.all(rows.slice(i, i + CONC).map(async (row) => {
      try {
        const newUrl = await uploadRemote(row.url);
        const u = await sb(`property_images?id=eq.${row.id}`, {
          method: "PATCH",
          body: JSON.stringify({ url: newUrl }),
        });
        if (!u.ok) throw new Error(`db update ${u.status}`);
        ok++;
      } catch (e) {
        fail++;
        console.error(`FAIL id=${row.id}: ${e.message}`);
      }
    }));
    console.log(`progress: ${Math.min(i + CONC, rows.length)}/${rows.length} (ok ${ok}, fail ${fail})`);
  }
  console.log(`\nDone. Migrated ${ok}, failed ${fail}.`);
  if (fail) console.log("Re-run the script to retry failures — already-migrated rows are skipped.");
}

main();
