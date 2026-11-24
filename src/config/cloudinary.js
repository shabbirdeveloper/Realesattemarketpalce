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
export function cdn(url, width) {
  if (!url || typeof url !== "string") return url || "";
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
