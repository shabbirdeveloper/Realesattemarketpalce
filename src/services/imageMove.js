/**
 * Admin: move existing images from Cloudinary to Supabase Storage, safely.
 *
 * For every stored Cloudinary URL (property photos, map images, agent and
 * profile photos — see image_sources() in schema_storage_fix28.sql):
 *  1. download the original from Cloudinary,
 *  2. save a full and a small copy in the bucket under a path that contains
 *     the property / row id (properties/<propertyId>/<imageId>-<hash>…),
 *  3. load both copies back from Supabase and compare their photo
 *     fingerprint with the original — a different picture is refused,
 *  4. only then switch that one row's URL (apply_image_move), which keeps the
 *     same row, so gallery order, cover photo and labels do not change.
 * The old URL is logged in image_moves, so undo_image_moves() puts it back.
 * Nothing is deleted from Cloudinary.
 */
import { supabase } from "../lib/supabase.js";
import { cdn } from "../config/cloudinary.js";
import { decodeImage, makeVariants, putVariants } from "./imageStorage.js";
import { hashFromSource, hashDistance } from "../utils/photoHash.js";

const MAX_DIFF_FULL = 6;   // of 64 bits — same picture is ~0–3, different pictures ~20+
const MAX_DIFF_SMALL = 8;

const isCloudinary = (u) => /res\.cloudinary\.com/i.test(u || "");
const isOurStorage = (u) => /\/storage\/v1\/object\/public\/property-images\//.test(u || "");

async function shortHash(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].slice(0, 5).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Load a picture by URL (for checking). Resolves the <img>, rejects if it does not load. */
export function loadPicture(url, timeoutMs = 45000) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const t = setTimeout(() => { img.src = ""; reject(new Error("timed out")); }, timeoutMs);
    img.onload = () => { clearTimeout(t); resolve(img); };
    img.onerror = () => { clearTimeout(t); reject(new Error("does not load")); };
    img.src = url;
  });
}
const fingerprint = (img) => hashFromSource(img, img.naturalWidth, img.naturalHeight);
const fresh = (url) => `${url}${url.includes("?") ? "&" : "?"}check=${Date.now()}`;

/** All stored image rows. onlyCloudinary = true → only those still to move. */
export async function listImageSources(onlyCloudinary = true) {
  const { data, error } = await supabase.rpc("image_sources", { p_only_cloudinary: onlyCloudinary });
  if (error) {
    if (/image_sources|function/i.test(error.message || ""))
      throw new Error("Run supabase/schema_storage_fix28.sql in Supabase first.");
    throw error;
  }
  return data || [];
}

/** Counts by where the image lives now. */
export async function scanImages() {
  const rows = await listImageSources(false);
  const c = { total: rows.length, cloudinary: 0, supabase: 0, other: 0 };
  for (const r of rows) {
    if (isCloudinary(r.url)) c.cloudinary++;
    else if (isOurStorage(r.url)) c.supabase++;
    else c.other++;
  }
  return c;
}

function basePath(row, h) {
  if (row.src_table === "property_images") return `properties/${row.property_id || "none"}/${row.src_id}-${h}`;
  if (row.src_table === "properties") return `properties/${row.src_id}/map-${h}`;
  if (row.src_table === "agents") return `agents/${row.src_id}/avatar-${h}`;
  return `profiles/${row.src_id}/avatar-${h}`;
}

/** Move one row. Returns { ok, newUrl } or throws with the reason. */
export async function moveOne(row) {
  const old = row.url;
  // 1) original from Cloudinary
  const res = await fetch(old, { mode: "cors" });
  if (!res.ok) throw new Error(`Cloudinary file not found (${res.status})`);
  const src = await decodeImage(await res.blob());
  let want;
  let variants;
  try {
    want = hashFromSource(src, src.naturalWidth || src.width, src.naturalHeight || src.height);
    variants = await makeVariants(src);
  } finally {
    src.close?.();
  }
  // 2) save both sizes under the row's own path
  const { url, smallUrl } = await putVariants(basePath(row, await shortHash(old)), variants, { upsert: true });
  // 3) read both back from Supabase and compare with the original
  const [full, small] = await Promise.all([loadPicture(fresh(url)), loadPicture(fresh(smallUrl))]);
  const dFull = hashDistance(want, fingerprint(full));
  const dSmall = hashDistance(want, fingerprint(small));
  if (dFull > MAX_DIFF_FULL || dSmall > MAX_DIFF_SMALL)
    throw new Error(`saved copy does not match the original (difference ${dFull}/${dSmall}), not switched`);
  // 4) switch this one row (only if it still has the old URL)
  const { data, error } = await supabase.rpc("apply_image_move", {
    p_table: row.src_table, p_id: row.src_id, p_column: row.src_column, p_old: old, p_new: url,
  });
  if (error) throw error;
  if (!data) throw new Error("row changed meanwhile, left as it is");
  return { ok: true, newUrl: url };
}

/**
 * Move every Cloudinary image. Safe to stop and run again: rows already moved
 * are no longer listed, failed ones are tried again next time.
 */
export async function moveAll({ onProgress = () => {}, shouldStop = () => false, concurrency = 3 } = {}) {
  const all = await listImageSources(true);
  // a profile photo that is the same file as an agent photo is switched together with the agent
  const agentUrls = new Set(all.filter((r) => r.src_table === "agents").map((r) => r.url));
  const rows = all.filter((r) => !(r.src_table === "profiles" && agentUrls.has(r.url)));
  const failed = [];
  let done = 0, moved = 0, next = 0;
  onProgress({ done, moved, failed, total: rows.length });
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < rows.length && !shouldStop()) {
      const row = rows[next++];
      try {
        await moveOne(row);
        moved++;
      } catch (e1) {
        try { // one retry (network hiccups)
          await new Promise((r) => setTimeout(r, 1500));
          await moveOne(row);
          moved++;
        } catch (e) {
          failed.push({ label: row.label, url: row.url, reason: e.message || String(e) });
        }
      }
      done++;
      onProgress({ done, moved, failed, total: rows.length });
    }
  }));
  return { done, moved, failed, total: rows.length, stopped: shouldStop() };
}

/**
 * Check that every image now on Supabase really loads (full and small copy).
 * Cloudinary and other links are counted, not loaded.
 */
export async function checkAll({ onProgress = () => {}, shouldStop = () => false, concurrency = 6 } = {}) {
  const rows = (await listImageSources(false)).filter((r) => isOurStorage(r.url));
  const broken = [];
  let done = 0, next = 0;
  onProgress({ done, broken, total: rows.length });
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < rows.length && !shouldStop()) {
      const r = rows[next++];
      const urls = [r.url];
      const small = cdn(r.url, 300);
      if (small !== r.url) urls.push(small);
      for (const u of urls) {
        try { await loadPicture(u); } catch (e) { broken.push({ label: r.label, url: u, reason: e.message }); break; }
      }
      done++;
      onProgress({ done, broken, total: rows.length });
    }
  }));
  return { done, broken, total: rows.length };
}

/** A few moved images (old Cloudinary vs new Supabase) to look at side by side. */
export async function sampleMoves(n = 8) {
  const { data, error } = await supabase
    .from("image_moves")
    .select("src_table,src_id,old_url,new_url")
    .order("moved_at", { ascending: false })
    .limit(400);
  if (error) throw error;
  const rows = [...(data || [])];
  for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; }
  return rows.slice(0, n);
}

/** Put every moved row back on its Cloudinary URL. Returns how many rows changed. */
export async function undoAllMoves() {
  const { data, error } = await supabase.rpc("undo_image_moves");
  if (error) throw error;
  return data || 0;
}
