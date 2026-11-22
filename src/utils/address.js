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
