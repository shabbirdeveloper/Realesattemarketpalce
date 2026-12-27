/**
 * What the assistant remembers from earlier conversations. No extra table: it reads the person's own saved chats
 * (row-level security: nobody else's), so deleting a conversation also deletes the memory of it.
 */
import { obj, ok } from "./toolkit.js";

const KEEP = ["remember", "yaad rakh", "yad rakh", "merk dir", "merke dir", "souviens", "retiens", "ricorda"];
const cut = (s, n) => { const t = String(s || "").replace(/\s+/g, " ").trim(); return t.length > n ? `${t.slice(0, n)}…` : t; };
const day = (iso) => String(iso || "").slice(0, 10);
const mine = (sb) => sb.from("ai_messages").select("conversation_id,role,content,created_at,direct").order("id", { ascending: false });

/** A few lines for the instructions: things to remember, and the latest questions of other conversations. */
export async function memoryText(sb, conversation) {
  const [notes, last] = await Promise.all([
    mine(sb).eq("role", "user").or(KEEP.map((k) => `content.ilike.%${k}%`).join(",")).limit(12).then((r) => r.data || [], () => []),
    mine(sb).eq("role", "user").eq("direct", false).neq("conversation_id", conversation).limit(8).then((r) => r.data || [], () => []),
  ]);
  const old = notes.filter((m) => m.conversation_id !== conversation), seen = new Set(old.map((m) => m.content)), line = (n) => (m) => `- ${day(m.created_at)}: ${cut(m.content, n)}`;
  const parts = [];
  if (old.length) parts.push(`The user asked you to remember (newest first; a newer one replaces an older one):\n${old.map(line(300)).join("\n")}`);
  const rest = last.filter((m) => !seen.has(m.content)); if (rest.length) parts.push(`Latest questions from other conversations:\n${rest.map(line(140)).join("\n")}`);
  return parts.join("\n");
}

export const search_my_chats = {
  title: "Looking through your earlier chats", module: "chat", roles: ["admin", "agent", "customer", "vendor"],
  description: "Search the user's own earlier conversations with you. Use it when the user refers to something said before that is not in this conversation ('the plan from yesterday', 'what did I ask last week'). Prices and availability found there are old: read them again.",
  schema: obj({ words: { type: "string", maxLength: 80, description: "one or two important words; empty = the latest messages" }, days: { type: "integer", minimum: 1, maximum: 400, description: "how far back" } }),
  async run(ctx, a) {
    let q = mine(ctx.sb); const w = String(a.words || "").replace(/[%_\\,()"]/g, " ").replace(/\s+/g, " ").trim();
    if (w) q = q.ilike("content", `%${w}%`);
    if (a.days) q = q.gte("created_at", new Date(Date.now() - a.days * 864e5).toISOString());
    const rows = ok(await q.limit(40)).filter((m) => m.conversation_id !== ctx.conversation).slice(0, 14);
    return { data: { found: rows.length, messages: rows.map((m) => ({ date: day(m.created_at), from: m.role === "user" ? "user" : "you", text: cut(m.content, 700) })), hint: rows.length ? undefined : "Nothing found. Try another word." } };
  },
};
