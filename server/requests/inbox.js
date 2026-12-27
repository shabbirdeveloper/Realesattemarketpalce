/**
 * Finds the vendors' replies in our Gmail inbox (IMAP, same app password as sending).
 * Reads only the envelopes of recent mails; a mail is opened only when it answers one of OUR open requests.
 * Nothing is changed in the mailbox (read-only, not marked as read).
 */
const ids = (v) => String(v || "").match(/<[^<>\s]+>/g) || [];
const bare = (s) => String(s || "").replace(/^\s*((re|aw|wg|fw|fwd|antw|sv|r)\s*(\[\d+\])?\s*:\s*)+/i, "").replace(/\s+/g, " ").trim().toLowerCase();

/** open: [{ request, message_id, subject, to, sent }] · mail: { inReplyTo, references, subject, from, date } → request id or null */
export function matchReply(mail, open) {
  const refs = new Set([...ids(mail.inReplyTo), ...ids(mail.references)]);
  const direct = open.find((o) => refs.has(o.message_id));
  if (direct) return direct.request;
  // some mail programs drop the reference: same subject, same person, and only one open request fits
  if (!/^\s*(re|aw|antw|sv|r)\s*(\[\d+\])?\s*:/i.test(mail.subject || "")) return null;
  const same = open.filter((o) => bare(o.subject) === bare(mail.subject) && String(o.to).toLowerCase() === String(mail.from).toLowerCase() && new Date(o.sent) <= new Date(mail.date || Date.now()));
  return new Set(same.map((o) => o.request)).size === 1 ? same[0].request : null;
}

/** → [{ request, messageId, thread, from, subject, text }] */
export async function readInbox({ cfg, open, createImap, parseMail, days = 6, max = 300, log = console }) {
  if (!open.length) return [];
  const client = createImap(cfg), found = [];
  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const uids = (await client.search({ since: new Date(Date.now() - days * 864e5) }, { uid: true })) || [];
      const hits = [];
      if (uids.length) for await (const m of client.fetch(uids.slice(-max), { uid: true, envelope: true, headers: ["references", "in-reply-to"], size: true }, { uid: true })) {
        const head = String(m.headers || "").replace(/\r?\n[ \t]+/g, " "), e = m.envelope || {};
        const mail = { inReplyTo: `${e.inReplyTo || ""} ${/^in-reply-to:(.*)$/im.exec(head)?.[1] || ""}`, references: /^references:(.*)$/im.exec(head)?.[1] || "", subject: e.subject, from: e.from?.[0]?.address || "", date: e.date };
        const request = mail.from.toLowerCase() === cfg.gmailUser ? null : matchReply(mail, open); // not our own mails
        if (request && e.messageId) hits.push({ request, uid: m.uid, size: m.size || 0, ...mail, messageId: e.messageId });
      }
      for (const h of hits.slice(-25)) {
        let text = "";
        if (h.size > 15e6) text = "[The mail is too large. Please open it in Gmail.]";
        else { const d = await client.fetchOne(String(h.uid), { source: true }, { uid: true }); const p = await parseMail(d.source); text = `${p.text || ""}${p.attachments?.length ? `\n\n[${p.attachments.length} attachment${p.attachments.length === 1 ? "" : "s"}: ${p.attachments.map((a) => a.filename || "file").join(", ").slice(0, 300)}]` : ""}`; }
        found.push({ request: h.request, messageId: h.messageId, thread: ids(h.references)[0] || ids(h.inReplyTo)[0] || "", from: h.from, subject: h.subject || "", text });
      }
    } finally { lock.release(); }
  } finally { await client.logout().catch((e) => log.warn?.("[worker] imap logout:", e?.message)); }
  return found;
}
