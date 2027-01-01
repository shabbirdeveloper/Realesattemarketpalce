/** Where a property comes from (admin only, see supabase/schema_source_fix36.sql). Plain functions, no network. */
export const NO_SOURCE = { referenceLink: "", companyName: "", ownerName: "" };

/** "airbnb.com/rooms/1" → "https://airbnb.com/rooms/1"; { value, error } */
export function cleanLink(raw) {
  const t = String(raw ?? "").trim();
  if (!t) return { value: "", error: "" };
  const bad = { value: t, error: "Reference link: please paste the full web address, for example https://www.airbnb.com/rooms/123" };
  if (/\s/.test(t) || t.length > 2000) return bad;
  const full = /^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[^/:]+\.[a-z]{2,}:\d/i.test(t) ? t : `https://${t.replace(/^\/+/, "")}`;
  let u; try { u = new URL(full); } catch { return bad; }
  // only web addresses: a "javascript:" link must never become clickable
  if (!/^https?:$/.test(u.protocol) || !/\.[a-z]{2,}$/i.test(u.hostname) || u.username || u.password) return bad;
  return { value: full, error: "" };
}
/** "airbnb.com" from a saved link, "" when it is not a web address */
export function siteOf(link) { const { value, error } = cleanLink(link); return value && !error ? new URL(value).hostname.replace(/^www\./, "") : ""; }
export const hasSource = (s) => !!(s && (s.referenceLink || s.companyName || s.ownerName));
export const sourceWords = (s) => (s ? `${s.companyName} ${s.ownerName} ${s.referenceLink}`.toLowerCase() : "");
export const toSource = (r) => ({ referenceLink: r?.reference_link || "", companyName: r?.company_name || "", ownerName: r?.owner_name || "" });
export const toSourceRow = (id, s) => ({ property_id: id, reference_link: cleanLink(s.referenceLink).value || null, company_name: s.companyName.trim().slice(0, 200) || null, owner_name: s.ownerName.trim().slice(0, 200) || null });
export const sameSource = (a, b) => ["referenceLink", "companyName", "ownerName"].every((k) => (a?.[k] || "").trim() === (b?.[k] || "").trim());
