/**
 * Gallery items may be a plain URL string or an object { url, label }.
 * These helpers normalize access so components work with either shape
 * (keeps things robust if the Supabase schema returns either later).
 */
import { cdn } from "../config/cloudinary.js";

export const imgUrl = (item, width) =>
  cdn(typeof item === "string" ? item : item?.url || "", width);

export const imgLabel = (item) =>
  typeof item === "string" ? "" : item?.label || "";
