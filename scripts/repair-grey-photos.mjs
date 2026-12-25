/**
 * Repair photos that are partly GREY (the lower part of the picture is a flat grey block).
 * Cause: those pictures were cut off while being copied to Cloudinary (10 Dec, when Supabase
 * was over its quota), and the cut-off copy was moved on. The full ORIGINALS are still in
 * Supabase Storage under property-images/properties/ — this script finds the matching original
 * for every grey photo and saves the full picture under props/repaired/ (new address, so no
 * browser keeps showing the old grey copy). Only that photo's address is updated in the
 * database; nothing else on the listing changes.
 *
 * Run on YOUR computer (Node 20+), in the project folder:
 *   npm install sharp --no-save
 *   set SUPABASE_URL=https://fdbpcguuuyszfsydgdhx.supabase.co
 *   set SUPABASE_SECRET_KEY=sb_secret_...
 *   node scripts/repair-grey-photos.mjs --dry     (finds and matches, changes nothing)
 *   node scripts/repair-grey-photos.mjs           (repairs the sure matches)
 *
 * Writes scripts/repair-grey-photos-report.txt: every grey photo, and what was done.
 */
import fs from "node:fs";

const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const DRY = process.argv.includes("--dry");
const BUCKET = "property-images";
const SIZES = [1600, 800, 300];
const TW = 32; // width of the small grey-scale copies used to compare pictures

if (!SUPABASE_URL || !KEY || KEY.startsWith("sb_publishable_")) {
  console.error("Set SUPABASE_URL and SUPABASE_SECRET_KEY (sb_secret_…) first (see the top of this file).");
  process.exit(1);
}
let sharp;
try { sharp = (await import("sharp")).default; } catch { console.error('Run "npm install sharp --no-save" first.'); process.exit(1); }

const auth = { apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: `Bearer ${KEY}` } : {}) };
const pub = (path) => `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, headers = {}) {
  for (let a = 1; ; a++) {
    try {
      const r = await fetch(url, { headers });
      if (!r.ok && r.status !== 206) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (a >= 3) throw e;
      await sleep(1500 * a);
    }
  }
}

async function listAll(prefix) {
  const out = [];
  for (let off = 0; ; off += 1000) {
    const r = await fetch(`${SUPABASE_URL}/storage/v1/object/list/${BUCKET}`, {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json" },
      body: JSON.stringify({ prefix, limit: 1000, offset: off, sortBy: { column: "name", order: "asc" } }),
    });
    if (!r.ok) throw new Error(`list ${r.status} ${(await r.text()).slice(0, 120)}`);
    const rows = await r.json();
    out.push(...rows.filter((f) => f.metadata));
    if (rows.length < 1000) break;
  }
  return out;
}

/** Small grey-scale copy: { w, h, px: Uint8Array } */
async function tiny(buf, rotate = true) {
  let s = sharp(buf);
  if (rotate) s = s.rotate();
  const { data, info } = await s.resize({ width: TW }).greyscale().raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, px: data };
}

/** First row from which the picture is flat grey to the bottom (or -1). Works on the 300px copy. */
async function greyStart(buf) {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info;
  const isGrey = (y) => {
    for (let x = 0; x < W; x += 3) {
      const i = (y * W + x) * C;
      if (Math.abs(data[i] - 128) > 4 || Math.abs(data[i + 1] - 128) > 4 || Math.abs(data[i + 2] - 128) > 4) return false;
    }
    return true;
  };
  let start = -1;
  for (let y = H - 1; y >= 0; y--) { if (isGrey(y)) start = y; else break; } // grey block must reach the bottom
  return start > 0 && (H - start) / H >= 0.08 ? { start, H, W } : null;
}

/** Width × height straight from the start of a JPEG (no full download needed). */
function jpegSize(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}
/** EXIF orientation 5–8 swaps width and height. */
async function shownSize(head) {
  const s = jpegSize(head);
  if (!s) return null;
  try {
    const meta = await sharp(head, { failOn: "none" }).metadata();
    if (meta.orientation >= 5) return { w: s.h, h: s.w };
  } catch { /* header only */ }
  return s;
}

/** Average difference of the visible (top) part. Lower = more alike. */
function diff(a, b, rows) {
  let sum = 0, n = 0;
  for (let y = 0; y < rows; y++) for (let x = 0; x < TW; x++) { sum += Math.abs(a.px[y * TW + x] - b.px[y * TW + x]); n++; }
  return n ? sum / n : 255;
}

const report = [];
const log = (s) => { console.log(s); report.push(s); };

// 1) find grey photos (300px copies are small and quick)
const migrated = (await listAll("props/migrated")).filter((f) => f.name.endsWith("-300.webp"));
log(`Checking ${migrated.length} photos for a grey block…`);
const grey = [];
let k = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (k < migrated.length) {
    const f = migrated[k++];
    try {
      const buf = await get(pub(`props/migrated/${f.name}`));
      const g = await greyStart(buf);
      if (g) grey.push({ base: f.name.replace(/-300\.webp$/, ""), buf, ...g });
    } catch { /* skip */ }
    if (k % 500 === 0) console.log(`  ${k}/${migrated.length} checked, ${grey.length} grey`);
  }
}));
log(`${grey.length} grey photos found.`);
if (!grey.length) { fs.writeFileSync("scripts/repair-grey-photos-report.txt", report.join("\n") + "\n"); process.exit(0); }

// 2) the originals: size from the first bytes, small copy only when the shape fits a grey photo
const originals = await listAll("properties");
log(`${originals.length} originals in properties/.`);
const shapes = grey.map((g) => g.W / g.H);
const fits = (ratio) => shapes.some((r) => Math.abs(r - ratio) / r < 0.02);
const cands = [];
let j = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (j < originals.length) {
    const f = originals[j++];
    try {
      const head = await get(pub(`properties/${f.name}`), { Range: "bytes=0-65535" });
      const s = await shownSize(head);
      if (!s || !fits(s.w / s.h)) continue;
      const full = await get(pub(`properties/${f.name}`));
      cands.push({ name: f.name, ratio: s.w / s.h, t: await tiny(full), full: null });
    } catch { /* skip unreadable */ }
    if (j % 200 === 0) console.log(`  ${j}/${originals.length} originals looked at, ${cands.length} possible`);
  }
}));

// 3) match each grey photo to the original whose top part looks the same
let fixed = 0, unsure = 0;
for (const g of grey) {
  const gt = await tiny(g.buf, false);
  const rows = Math.max(2, Math.floor((g.start / g.H) * gt.h) - 1);
  const scored = cands
    .filter((c) => Math.abs(c.ratio - g.W / g.H) / (g.W / g.H) < 0.02 && c.t.h >= rows)
    .map((c) => ({ c, d: diff(gt, c.t, rows) }))
    .sort((a, b) => a.d - b.d);
  const best = scored[0], second = scored[1];
  const sure = best && best.d < 8 && (!second || second.d - best.d > 6);
  if (!sure) {
    unsure++;
    log(`NO SURE MATCH  ${g.base}  (best ${best ? best.d.toFixed(1) + " " + best.c.name : "none"}${second ? `, next ${second.d.toFixed(1)}` : ""})`);
    continue;
  }
  if (DRY) { log(`match  ${g.base}  ←  properties/${best.c.name}  (diff ${best.d.toFixed(1)})`); fixed++; continue; }
  try {
    const full = await get(pub(`properties/${best.c.name}`));
    for (const size of SIZES) {
      const out = await sharp(full).rotate().resize({ width: size, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/props/repaired/${g.base}-${size}.webp`, {
        method: "POST",
        headers: { ...auth, "Content-Type": "image/webp", "Cache-Control": "max-age=31536000", "x-upsert": "true" },
        body: out,
      });
      if (!r.ok) throw new Error(`upload ${r.status}`);
    }
    // the photo row: migrated files are named after the row id
    const newUrl = pub(`props/repaired/${g.base}-1600.webp`);
    const oldUrl = pub(`props/migrated/${g.base}-1600.webp`);
    const pr = await fetch(`${SUPABASE_URL}/rest/v1/property_images?url=eq.${encodeURIComponent(oldUrl)}`, {
      method: "PATCH",
      headers: { ...auth, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({ url: newUrl }),
    });
    if (!pr.ok) throw new Error(`database ${pr.status}`);
    const rows = await pr.json();
    if (!rows.length) log(`  (no property photo row pointed to ${g.base} — maybe an agent photo)`);
    fixed++;
    log(`REPAIRED  ${g.base}  ←  properties/${best.c.name}`);
  } catch (e) {
    unsure++;
    log(`FAILED  ${g.base}: ${e.message}`);
  }
}
log(`\n${DRY ? "Would repair" : "Repaired"}: ${fixed}   ·   no sure match: ${unsure}`);
if (!DRY && fixed) log("Open the property again (Ctrl+F5) — the full photos show on the page and in new PDFs.");
fs.writeFileSync("scripts/repair-grey-photos-report.txt", report.join("\n") + "\n");
