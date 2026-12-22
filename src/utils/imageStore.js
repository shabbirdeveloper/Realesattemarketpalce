import { supabase } from "../lib/supabase.js";

/**
 * Photos live in Supabase Storage (public bucket "property-images").
 * Every photo is saved ONCE in three ready sizes, so the site never needs a
 * paid resize service and pages stay light:
 *   …/<id>-1600.webp  (property page, PDFs)  ← this URL is stored in the database
 *   …/<id>-800.webp   (cards)
 *   …/<id>-300.webp   (thumbnails, search list)
 * cdn(url, width) in config/cloudinary.js picks the right one.
 */
export const BUCKET = "property-images";
export const SIZES = [1600, 800, 300];

async function decode(file) {
  if (typeof createImageBitmap === "function") {
    try { return await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { /* fall back */ }
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("This file is not a photo the browser can read."));
    img.src = URL.createObjectURL(file);
  });
}

function toBlob(canvas, type, q) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, q));
}

/** One size, never upscaled. WebP where the browser can make it, else JPEG. */
async function resized(src, maxW) {
  const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight;
  const scale = Math.min(1, maxW / w0);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w0 * scale));
  c.height = Math.max(1, Math.round(h0 * scale));
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, c.width, c.height);
  let blob = await toBlob(c, "image/webp", 0.82);
  if (!blob || blob.type !== "image/webp") blob = await toBlob(c, "image/jpeg", 0.85);
  return blob;
}

const rid = () =>
  (crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

/** Upload one photo in three sizes; returns the public URL of the 1600 version. */
export async function uploadImageSet(file, folder = "props") {
  if (!file || !/^image\//.test(file.type)) throw new Error("Please choose a photo (JPG, PNG or WebP).");
  if (file.size > 25 * 1024 * 1024) throw new Error("This photo is larger than 25 MB.");
  const src = await decode(file);
  const id = rid();
  const day = new Date().toISOString().slice(0, 7); // 2026-12
  let main = "";
  for (const size of SIZES) {
    const blob = await resized(src, size);
    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    const path = `${folder}/${day}/${id}-${size}.${ext}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, {
      contentType: blob.type,
      cacheControl: "31536000", // a year: the file never changes (new photo = new name)
      upsert: false,
    });
    if (error) throw new Error(error.message || "Upload failed.");
    if (size === SIZES[0]) main = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }
  src.close?.();
  return main;
}
