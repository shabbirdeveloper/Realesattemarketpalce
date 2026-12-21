/**
 * Photo fingerprints (dHash, 64 bit) — "which property is this picture?"
 * The same photo still matches after resizing, compression, small crops or
 * colour changes (WhatsApp, other websites, screenshots …).
 */
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import { cdn } from "../config/cloudinary.js";

/** 9×8 greyscale → 64 bits (is each pixel brighter than its right neighbour?) → signed 64-bit string. */
export function hashFromSource(src, w, h) {
  // step 1: 36×32 (smooth, so big and small copies give the same result);
  // trim 3% each side so small borders / crops matter less
  const m = document.createElement("canvas");
  m.width = 36;
  m.height = 32;
  const mx = m.getContext("2d");
  mx.imageSmoothingEnabled = true;
  mx.imageSmoothingQuality = "high";
  const cx = w * 0.03, cy = h * 0.03;
  mx.drawImage(src, cx, cy, w - 2 * cx, h - 2 * cy, 0, 0, 36, 32);
  // step 2: 9×8
  const c = document.createElement("canvas");
  c.width = 9;
  c.height = 8;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(m, 0, 0, 36, 32, 0, 0, 9, 8);
  const d = ctx.getImageData(0, 0, 9, 8).data;
  const g = (x, y) => { const i = (y * 9 + x) * 4; return d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; };
  let v = 0n;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) v = (v << 1n) | (g(x, y) > g(x + 1, y) ? 1n : 0n);
  return BigInt.asIntN(64, v).toString(); // Postgres bigint
}

/** How many of the 64 bits differ between two fingerprints (0 = same picture). */
export function hashDistance(a, b) {
  let x = BigInt.asUintN(64, BigInt(a) ^ BigInt(b));
  let n = 0;
  while (x) { n += Number(x & 1n); x >>= 1n; }
  return n;
}

/** Fingerprint of a picture file the user picked. */
export async function hashFile(file) {
  const bmp = await createImageBitmap(file);
  try { return hashFromSource(bmp, bmp.width, bmp.height); } finally { bmp.close?.(); }
}

/** Fingerprint of a photo on the site (loads a small copy). */
export function hashUrl(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try { resolve(hashFromSource(img, img.naturalWidth, img.naturalHeight)); } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = cdn(url, 256);
  });
}

/** Properties whose photos look like this file, best first: [{ propertyId, url, distance }]. */
export async function findByPhoto(file) {
  const h = await hashFile(file);
  const { data, error } = await supabase.rpc("match_image_hash", { p_hash: h, p_max: 12 });
  if (error) {
    if (/match_image_hash|function/i.test(error.message || ""))
      throw new Error("Photo search is not set up yet — run schema_photohash_fix22.sql in Supabase.");
    throw error;
  }
  const best = new Map(); // one row per property (its closest photo)
  for (const r of data || []) if (!best.has(r.property_id)) best.set(r.property_id, { propertyId: r.property_id, url: r.url, distance: r.distance });
  return [...best.values()];
}

/**
 * Admin: fingerprint every photo that has none yet (new uploads + old photos).
 * Safe to run again any time — it only does what is missing.
 */
export async function fillMissingHashes({ propertyId = null, onProgress = () => {}, shouldStop = () => false } = {}) {
  if (!isSupabaseConfigured) return 0;
  let done = 0;
  for (;;) {
    if (shouldStop()) break;
    let q = supabase.from("property_images").select("id,url").is("phash", null).limit(60);
    if (propertyId) q = q.eq("property_id", propertyId);
    const { data, error } = await q;
    if (error) throw error;
    if (!data?.length) break;
    const rows = [];
    let next = 0;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (next < data.length) {
        const r = data[next++];
        const h = await hashUrl(r.url);
        // unreadable photo → 0 so it is not retried forever (0 never matches a real picture well)
        rows.push({ id: r.id, h: h ?? "0" });
      }
    }));
    const { error: e2 } = await supabase.rpc("set_image_hashes", { p_rows: rows });
    if (e2) throw e2;
    done += rows.length;
    onProgress(done);
    if (propertyId && data.length < 60) break;
  }
  return done;
}

export async function hashTodoCount() {
  const { data, error } = await supabase.rpc("image_hash_todo");
  if (error) return null;
  return data;
}
