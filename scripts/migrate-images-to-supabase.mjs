/**
 * Move every photo to Supabase Storage (from Cloudinary or old Supabase files)
 * and save it in three ready sizes: <id>-1600.webp, <id>-800.webp, <id>-300.webp.
 * The database keeps the -1600 URL; the website picks the smaller ones itself.
 *
 * Run on YOUR computer (Node 20+), in the project folder. Secrets stay on your machine:
 *
 *   npm install sharp --no-save
 *   set SUPABASE_URL=https://fdbpcguuuyszfsydgdhx.supabase.co
 *   set SUPABASE_SECRET_KEY=sb_secret_...        (Supabase → Settings → API Keys)
 *   node scripts/migrate-images-to-supabase.mjs --dry     (only counts)
 *   node scripts/migrate-images-to-supabase.mjs           (does it)
 *
 * Safe to stop and run again: photos already moved are skipped.
 * Photos that could not be downloaded are listed in scripts/migrate-images-failed.txt
 * and keep their old address (nothing is lost).
 */
import fs from "node:fs";

const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const DRY = process.argv.includes("--dry");
const BUCKET = "property-images";
const SIZES = [1600, 800, 300];
const SIZED = /\/storage\/v1\/object\/public\/property-images\/.+-(1600|800|300)\.(webp|jpg)$/;

if (!SUPABASE_URL || !KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_SECRET_KEY first (see the top of this file).");
  process.exit(1);
}
if (KEY.startsWith("sb_publishable_")) {
  console.error("That is the public key. Use the SECRET key (sb_secret_…) from Supabase → Settings → API Keys.");
  process.exit(1);
}

let sharp;
try { sharp = (await import("sharp")).default; } catch {
  console.error('Run "npm install sharp --no-save" first.');
  process.exit(1);
}

const auth = {
  apikey: KEY,
  ...(KEY.startsWith("eyJ") ? { Authorization: `Bearer ${KEY}` } : {}), // old JWT keys also need this
};

async function rest(path, opts = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...opts,
    headers: { ...auth, "Content-Type": "application/json", Prefer: "return=minimal", ...(opts.headers || {}) },
  });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 ? null : r.json();
}

async function allRows(table, cols) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const rows = await rest(`${table}?select=${cols}&order=id.asc`, { headers: { Range: `${from}-${from + 999}`, Prefer: "" } });
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

async function upload(path, buf) {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST",
    headers: { ...auth, "Content-Type": "image/webp", "Cache-Control": "max-age=31536000", "x-upsert": "true" },
    body: buf,
  });
  if (!r.ok) throw new Error(`upload ${r.status} ${(await r.text()).slice(0, 200)}`);
}

const publicUrl = (path) => `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Google Drive "lh3…/d/<id>" links: the direct download link is a second chance. */
const driveId = (url) => (url.match(/googleusercontent\.com\/d\/([\w-]{10,})/) || url.match(/drive\.google\.com\/.*[?&/]id=([\w-]{10,})/) || url.match(/drive\.google\.com\/file\/d\/([\w-]{10,})/) || [])[1];

/** Download the picture; tries 3 times (internet hiccups), Google Drive also via its download link. */
async function download(url) {
  const tries = [url];
  const id = driveId(url);
  if (id) tries.push(`https://drive.google.com/uc?export=download&id=${id}`);
  let last = "";
  for (const u of tries) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const r = await fetch(u, { redirect: "follow" });
        if (r.status === 404 || r.status === 403) { last = `download ${r.status}`; break; } // not there / not shared → next link
        if (!r.ok) throw new Error(`download ${r.status}`);
        const type = r.headers.get("content-type") || "";
        const buf = Buffer.from(await r.arrayBuffer());
        if (/text\/html/i.test(type)) { last = id ? "Google Drive file is not shared publicly or was deleted" : "not a picture"; break; }
        return buf;
      } catch (e) {
        last = e.message;
        await sleep(1500 * attempt);
      }
    }
  }
  throw new Error(last || "download failed");
}

async function uploadRetry(path, buf) {
  for (let attempt = 1; ; attempt++) {
    try { return await upload(path, buf); } catch (e) {
      if (attempt >= 3) throw e;
      await sleep(2000 * attempt);
    }
  }
}

async function moveOne(url, base) {
  const input = await download(url);
  for (const size of SIZES) {
    let out;
    try {
      out = await sharp(input).rotate().resize({ width: size, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    } catch {
      throw new Error("not a picture sharp can read (maybe HEIC or a broken file)");
    }
    await uploadRetry(`${base}-${size}.webp`, out);
  }
  return publicUrl(`${base}-1600.webp`);
}

async function run(label, rows, field, table, folder) {
  const todo = rows.filter((r) => r[field] && /^https?:\/\//.test(r[field]) && !SIZED.test(r[field]));
  console.log(`${label}: ${rows.length} rows, ${todo.length} to move`);
  if (DRY || !todo.length) return [];
  const failed = [];
  let done = 0, next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const row = todo[next++];
      try {
        const url = await moveOne(row[field], `${folder}/migrated/${row.id}`);
        await rest(`${table}?id=eq.${row.id}`, { method: "PATCH", body: JSON.stringify({ [field]: url }) });
      } catch (e) {
        failed.push(`${table} ${row.id} ${row[field]} — ${String(e.message).split("\n")[0].replace(/<[^>]*>/g, "").slice(0, 120)}`);
      }
      done++;
      if (done % 25 === 0 || done === todo.length) console.log(`  ${label}: ${done}/${todo.length} (${failed.length} failed)`);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return failed;
}

const failed = [
  ...(await run("Property photos", await allRows("property_images", "id,url"), "url", "property_images", "props")),
  ...(await run("Agent photos", await allRows("agents", "id,avatar"), "avatar", "agents", "avatars")),
];
if (failed.length) {
  fs.writeFileSync("scripts/migrate-images-failed.txt", failed.join("\n") + "\n");
  console.log(`\n${failed.length} photos could not be moved — see scripts/migrate-images-failed.txt (they keep their old address).`);
} else if (!DRY) {
  console.log("\nAll photos are in Supabase Storage now.");
}
