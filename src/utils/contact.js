/** Mask contact details for non-privileged viewers.
 *  Phone: keep country code, hide the rest  → "+41 ••• ••• ••"
 *  Email: keep 2 letters + domain           → "he•••••@swissproperty.ch"
 *  Admin & approved agents see the real values. */
export function maskPhone(phone) {
  if (!phone) return phone;
  const m = String(phone).trim().match(/^(\+\d{1,3})/);
  const cc = m ? m[1] : "";
  return `${cc} ••• ••• ••`.trim();
}

export function maskEmail(email) {
  if (!email) return email;
  const [user, domain] = String(email).split("@");
  if (!domain) return "•••••";
  return `${user.slice(0, 2)}•••••@${domain}`;
}
