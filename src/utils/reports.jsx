/* Property reports — reasons, icons and the text format shared by the report
   sheet (ReportPropertyButton) and the admin Reports page.

   A report is stored as plain text in property_reports.message:
     line 1   "<Reason>" or "<Reason>: <details>"
     "“note”" the reporter's own words (optional)
     "[photos] url url …" the photos tapped as wrong (optional)
   Older reports (just a reason, or free text) still read fine. */

/** [key, title, line under the title] — the client's order. */
export const REASONS = [
  ["room", "Room mismatch", "A room is not as described"],
  ["photos", "Wrong photos", "Photos are of another place or out of date"],
  ["price", "Wrong price", "The price shown is not right"],
  ["place", "Wrong distance / location", "Address, km or walking time is off"],
  ["facts", "Beds / baths / guests incorrect", "The numbers do not match"],
  ["gone", "Property not available", "It is booked or no longer offered"],
  ["other", "Something else", "Tell us in your own words"],
];

const PATHS = {
  room: <path d="M3 18V8M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" />,
  photos: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M21 16l-5-5-8 8" /></>,
  price: <path d="M12 3v18M16.5 7.5c0-1.7-2-3-4.5-3s-4.5 1.3-4.5 3 2 2.5 4.5 3 4.5 1.3 4.5 3-2 3-4.5 3-4.5-1.3-4.5-3" />,
  place: <><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  facts: <path d="M4 7h16M4 12h16M4 17h10" />,
  gone: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M8 3v4M16 3v4M10 13l4 4M14 13l-4 4" /></>,
  other: <path d="M4 5h16v11H9l-5 4z" />,
};

export function ReasonIcon({ k, size = 21, width = 1.8 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={width}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[k] || PATHS.other}
    </svg>
  );
}

export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Build the stored text + what the "Report sent" sheet shows. */
export function buildReportMessage({ k, x = {}, note = "", shown = [0, 0, 0], photoUrls = [] }) {
  const reason = (REASONS.find((r) => r[0] === k) || REASONS[REASONS.length - 1])[1];
  const summary = {
    room: x.room,
    photos: x.photos?.length ? `Photo ${x.photos.map((i) => i + 1).join(", ")}` : "",
    price: x.price ? `Correct price CHF ${Number(x.price).toLocaleString("de-CH")}` : "",
    place: x.place,
    facts: x.facts
      ? `${plural(x.facts[0], "bedroom")}, ${plural(x.facts[1], "bathroom")}, ${plural(x.facts[2], "guest")} (shown ${shown.join(", ")})`
      : "",
    gone: x.gone,
    other: "",
  }[k] || "";
  const lines = [summary ? `${reason}: ${summary}` : reason];
  if (note) lines.push(`“${note.replace(/[“”]/g, '"')}”`);
  if (photoUrls.length) lines.push(`[photos] ${photoUrls.join(" ")}`);
  let message = lines.join("\n");
  if (message.length > 2000) message = message.slice(0, 2000); // database limit
  return { message, reason, summary };
}

/** Read a stored report back: { k, reason, summary, note, photos[] }. */
export function parseReport(message) {
  const lines = String(message || "").split("\n");
  const first = lines[0] || "";
  const hit = REASONS.find(([, t]) => first === t || first.startsWith(`${t}: `));
  const photos = [];
  const notes = [];
  for (const ln of lines.slice(1)) {
    if (ln.startsWith("[photos] ")) photos.push(...ln.slice(9).split(" ").filter(Boolean));
    else if (ln.trim()) notes.push(ln.replace(/^“|”$/g, ""));
  }
  if (!hit) {
    // old free-text report
    return { k: "other", reason: "Something else", summary: "", note: String(message || "").trim(), photos: [] };
  }
  const summary = first.length > hit[1].length ? first.slice(hit[1].length + 2) : "";
  return { k: hit[0], reason: hit[1], summary, note: notes.join("\n"), photos };
}
