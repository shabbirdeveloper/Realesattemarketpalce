/** Locations currently offered in search/filter UIs.
 *  Other locations stay in the database — just hidden from these controls. */
export const ACTIVE_LOCATIONS = [
  "Davos Region",   // umbrella — matches every Davos area
  "Davos Dorf",
  "Davos Platz",
  "Davos Wolfgang",
  "Davos Frauenkirch",
  "Davos Wiesen",
  "Alvaneu",
  "Klosters",
];

/** Postal codes — a property also matches when its address carries the code. */
export const LOCATION_ZIP = {
  "Davos Frauenkirch": ["7276"],
  "Davos Wiesen": ["7494"],
  "Alvaneu": ["7493", "7492", "7473"], // 7493 as given; Alvaneu Dorf / Bad also covered
};

/** Extra spellings that mean the same place. */
const ALIASES = {
  "Davos Frauenkirch": ["frauenkirch"],
  "Davos Wiesen": ["wiesen"],
  "Alvaneu": ["alvaneu"],
};

/** Does property p belong to location l? */
export function matchesLocation(p, l) {
  if (!l) return true;
  const loc = (p.location || "").toLowerCase();
  if (l === "Davos Region") {
    return loc.includes("davos") || matchesLocation(p, "Davos Frauenkirch") || matchesLocation(p, "Davos Wiesen");
  }
  if (p.location === l) return true;
  const zips = LOCATION_ZIP[l];
  const names = ALIASES[l];
  if (!zips && !names) return false;
  const addr = `${p.address || ""} ${p.title || ""}`.toLowerCase();
  if (zips && zips.some((z) => new RegExp(`\\b${z}\\b`).test(addr))) return true;
  return !!names && names.some((n) => loc.includes(n) || addr.includes(n));
}
