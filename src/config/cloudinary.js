/**
 * Image delivery helper.
 * New images live on Supabase Storage (see services/imageStorage.js) in two
 * sizes; older ones may still be on Cloudinary until they are moved.
 * cdn(url, width) picks the right file for both and returns any other URL
 * unchanged, so every stored link keeps working. Only PUBLIC values live here.
 */
export const CLOUD_NAME = "lwxckorb";

const SMALL_MAX = 800; // keep in step with SMALL_MAX in services/imageStorage.js
const V2 = /\.v2\.(webp|jpg)(?=$|[?#])/;

/**
 * Supabase file from the new uploader → its small copy for widths ≤ 800.
 * Cloudinary URL → automatic optimization (and optional width), as before.
 */
export function cdn(url, width) {
  if (!url || typeof url !== "string") return url || "";

  if (url.includes("/storage/v1/object/public/") && V2.test(url)) {
    return width && width <= SMALL_MAX ? url.replace(V2, ".v2.sm.$1") : url;
  }

  const marker = "/upload/";
  if (!url.includes("res.cloudinary.com") || !url.includes(marker)) return url;
  if (/\/upload\/[^/]*(f_auto|q_auto)/.test(url)) return url; // already transformed
  const t = width ? `f_auto,q_auto,w_${width},c_limit` : "f_auto,q_auto";
  return url.replace(marker, `${marker}${t}/`);
}
