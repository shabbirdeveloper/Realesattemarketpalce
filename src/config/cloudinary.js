/**
 * Cloudinary delivery + upload config.
 * Images are served from Cloudinary (auto-optimized) to keep
 * Supabase egress near zero. Only PUBLIC values live here.
 */
export const CLOUD_NAME = "lwxckorb";
export const UPLOAD_PRESET = "swisproperty"; // unsigned preset

/**
 * Add automatic optimization (and optional width) to a Cloudinary URL.
 * Non-Cloudinary URLs are returned unchanged, so old Supabase links
 * keep working during/after migration.
 */
/* Photos saved in Supabase Storage in three sizes: <id>-1600 / -800 / -300 (utils/imageStore.js). */
const SB_SIZED = /(\/storage\/v1\/object\/public\/property-images\/.+-)(1600|800|300)(\.(?:webp|jpg))$/;

export function cdn(url, width) {
  if (!url || typeof url !== "string") return url || "";
  const sized = url.match(SB_SIZED);
  if (sized) {
    const want = !width ? 1600 : width <= 300 ? 300 : width <= 800 ? 800 : 1600;
    return url.replace(SB_SIZED, `$1${want}$3`);
  }
  const marker = "/upload/";
  if (!url.includes("res.cloudinary.com") || !url.includes(marker)) return url;
  if (/\/upload\/[^/]*(f_auto|q_auto)/.test(url)) return url; // already transformed
  const t = width ? `f_auto,q_auto,w_${width},c_limit` : "f_auto,q_auto";
  return url.replace(marker, `${marker}${t}/`);
}

/** Upload a file straight to Cloudinary (unsigned preset) and return its URL. */
export async function uploadToCloudinary(file) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("upload_preset", UPLOAD_PRESET);
  fd.append("folder", "swissproperty");
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
    { method: "POST", body: fd }
  );
  const json = await res.json();
  if (!res.ok || !json.secure_url) {
    throw new Error(json?.error?.message || "Image upload failed");
  }
  return json.secure_url;
}
