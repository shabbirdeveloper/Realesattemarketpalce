/**
 * Image uploads to Supabase Storage (public "property-images" bucket).
 *
 * Every picture is saved in two sizes, made in the browser at upload time:
 *   <base>.v2.webp     full   (longest side ≤ 2000 px)
 *   <base>.v2.sm.webp  small  (longest side ≤ 800 px, for cards / thumbnails)
 * cdn() in config/cloudinary.js picks the small file for small widths, so
 * no paid Supabase image transformations are needed.
 * (Browsers that cannot write WebP, e.g. older Safari, save .v2.jpg instead.)
 */
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";

export const BUCKET = "property-images";
export const FULL_MAX = 2000;
export const SMALL_MAX = 800;
const QUALITY = 0.86;
const MAX_FILE_MB = 30;

/** Decode any image blob the browser can read (respects phone photo rotation). */
export async function decodeImage(blob) {
  try {
    return await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    // older browsers: fall back to an <img>
    const u = URL.createObjectURL(blob);
    try {
      return await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("This picture could not be read. Please use JPG, PNG or WebP."));
        img.src = u;
      });
    } finally {
      setTimeout(() => URL.revokeObjectURL(u), 0);
    }
  }
}

const sizeOf = (src) => ({ w: src.naturalWidth || src.width, h: src.naturalHeight || src.height });

function scaled(src, max) {
  const { w, h } = sizeOf(src);
  const s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * s));
  c.height = Math.max(1, Math.round(h * s));
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

const toBlob = (c, type) => new Promise((resolve) => c.toBlob(resolve, type, QUALITY));

async function encode(canvas, preferJpeg) {
  if (!preferJpeg) {
    const webp = await toBlob(canvas, "image/webp");
    if (webp && webp.type === "image/webp") return { blob: webp, ext: "webp", type: "image/webp" };
  }
  // Safari etc. silently return PNG for WebP → use JPEG (white behind transparent parts)
  const flat = document.createElement("canvas");
  flat.width = canvas.width;
  flat.height = canvas.height;
  const fx = flat.getContext("2d");
  fx.fillStyle = "#ffffff";
  fx.fillRect(0, 0, flat.width, flat.height);
  fx.drawImage(canvas, 0, 0);
  const jpg = await toBlob(flat, "image/jpeg");
  if (!jpg) throw new Error("Could not prepare the picture for upload.");
  return { blob: jpg, ext: "jpg", type: "image/jpeg" };
}

/** Full + small versions of a decoded picture (same file type for both). */
export async function makeVariants(src) {
  const full = await encode(scaled(src, FULL_MAX));
  const small = await encode(scaled(src, SMALL_MAX), full.ext === "jpg");
  return { full, small };
}

export function publicUrl(path) {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Upload both versions under <base>; returns { url, smallUrl, path }. */
export async function putVariants(base, { full, small }, { upsert = false } = {}) {
  const path = `${base}.v2.${full.ext}`;
  const smallPath = `${base}.v2.sm.${full.ext}`;
  const opts = { cacheControl: "31536000", upsert };
  const store = supabase.storage.from(BUCKET);
  // small first: the full URL is only used once both exist
  const a = await store.upload(smallPath, small.blob, { ...opts, contentType: small.type });
  if (a.error) throw a.error;
  const b = await store.upload(path, full.blob, { ...opts, contentType: full.type });
  if (b.error) throw b.error;
  return { url: publicUrl(path), smallUrl: publicUrl(smallPath), path };
}

/**
 * Upload a picture the user picked and return its public URL.
 * folder: e.g. "properties/<id>", "agents" (a random name is added).
 */
export async function uploadPhoto(file, folder = "uploads") {
  if (!isSupabaseConfigured) throw new Error("Image upload needs Supabase.");
  if (!file) throw new Error("No file picked.");
  if (file.type && !file.type.startsWith("image/")) throw new Error("Please pick an image file (JPG, PNG or WebP).");
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`Image is too large (max ${MAX_FILE_MB} MB).`);
  const src = await decodeImage(file);
  try {
    const variants = await makeVariants(src);
    const clean = String(folder).replace(/[^a-zA-Z0-9/_-]/g, "").replace(/^\/+|\/+$/g, "") || "uploads";
    const { url } = await putVariants(`${clean}/${crypto.randomUUID()}`, variants);
    return url;
  } finally {
    src.close?.();
  }
}
