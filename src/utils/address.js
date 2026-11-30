/**
 * Hide street/house numbers from an address for non-admin viewers.
 * "Talstrasse 15A, 7270 Davos" -> "Talstrasse, 7270 Davos"
 * (4-digit Swiss postal codes are kept.)
 */
export function maskAddress(addr) {
  if (!addr) return addr;
  return addr
    .split(",")
    .map((seg) =>
      seg
        .replace(/(^|\s)\d{1,3}[a-zA-Z]?(?=\s|$)/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean)
    .join(", ");
}

/** Full address for admin, masked for everyone else. */
export function displayAddress(addr, isAdmin) {
  return isAdmin ? addr : maskAddress(addr);
}

/**
 * Address WITHOUT repeating what is already on screen.
 * - drops the property name if the address starts with it
 *   ("Salzgäbastrasse 3G" + "Salzgäbastrasse 3G, Apt 17, 7260 Davos Dorf" → "Apt 17, 7260 Davos Dorf")
 * - optionally drops the town segment ("7260 Davos Dorf") when the town is shown above
 * Returns "" when nothing new is left.
 */
export function addressExtra(addr, title, location) {
  const a = String(addr || "").trim();
  if (!a) return "";
  const t = String(title || "").trim().toLowerCase();
  const low = a.toLowerCase();
  let rest = a;
  if (t && low.startsWith(t)) rest = a.slice(t.length);
  else if (t && t.includes(low)) rest = "";
  const loc = String(location || "").trim().toLowerCase();
  return rest
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => !(loc && s.replace(/^\d{4}\s*/, "").toLowerCase() === loc))
    // drop any part already written in the name ("Promenade 76", "7270 Davos")
    .filter((s) => !(t && t.replace(/,/g, " ").replace(/\s+/g, " ").includes(s.toLowerCase())))
    .join(", ");
}
