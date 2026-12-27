/** Browser side of the AI assistant. Answers come from /api/ai/chat as a stream; everything else is guarded by the database (fix33). */
import { supabase } from "../lib/supabase.js";

const call = async (fn, args) => { const { data, error } = await supabase.rpc(fn, args); if (error) throw error; return data; };
const read = async (q) => { const { data, error } = await q; if (error) throw error; return data || []; };
const token = async () => (await supabase.auth.getSession()).data?.session?.access_token;

/** { on, role, modules, alerts } */
export const aiState = () => call("ai_state");
export const dismissAlert = (id) => call("ai_dismiss_alert", { p_id: id });
export const rejectAction = (id) => call("ai_reject", { p_id: id });
export const conversations = () => read(supabase.from("ai_conversations").select("id,title,updated_at").order("updated_at", { ascending: false }).limit(200));
export const deleteConversation = async (id) => { const { error } = await supabase.from("ai_conversations").delete().eq("id", id); if (error) throw error; };
export async function conversation(id) {
  const rows = (await read(supabase.from("ai_messages").select("id,role,content,cards,status,approval_id").eq("conversation_id", id).order("id", { ascending: false }).limit(100))).reverse(), ids = rows.map((r) => r.approval_id).filter(Boolean);
  const asks = ids.length ? await read(supabase.from("ai_approvals").select("id,title,details,status,expires_at").in("id", ids)) : [];
  return rows.map((r) => { const a = asks.find((x) => x.id === r.approval_id); return { key: `m${r.id}`, role: r.role, text: r.content, cards: r.cards || [], failed: r.status === "failed", confirm: a ? { id: a.id, title: a.title, details: a.details, expires: a.expires_at, state: a.status } : null }; });
}
/** All messages that contain the words (own conversations only). */
export async function searchConversations(words) {
  const w = words.replace(/[%_\\,()]/g, " ").trim(); if (!w) return null;
  return new Set((await read(supabase.from("ai_messages").select("conversation_id").ilike("content", `%${w}%`).limit(500))).map((r) => r.conversation_id));
}

/** Ask, ready-made question or confirmation. on(event) is called for every part of the answer. */
export async function chat(body, on, signal) {
  const t = await token();
  if (!t) return on({ event: "error", code: "NOT_ALLOWED", message: "Please sign in again." });
  let done = false;
  const pass = (e) => { if (e.event === "done" || e.event === "error") done = true; on(e); };
  try {
    const res = await fetch("/api/ai/chat", { method: "POST", signal, headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` }, body: JSON.stringify(body) });
    if (!/event-stream/.test(res.headers.get("content-type") || "")) { const j = await res.json().catch(() => null); return pass({ event: "error", code: res.status === 503 ? "NO_SETUP" : "ERROR", message: j?.message || "The assistant cannot be reached at the moment. Please try again." }); }
    const r = res.body.getReader(), dec = new TextDecoder(); let buf = "";
    for (;;) {
      const { value, done: end } = await r.read(); if (end) break;
      buf += dec.decode(value, { stream: true }); const parts = buf.split("\n\n"); buf = parts.pop();
      for (const p of parts) if (p.startsWith("data: ")) { let e = null; try { e = JSON.parse(p.slice(6)); } catch { /* skip */ } if (e) pass(e); }
    }
    if (!done) pass({ event: "error", code: "CUT", message: "The answer was interrupted. Please try again." });
  } catch { if (!signal?.aborted && !done) pass({ event: "error", code: "NETWORK", message: "No connection. Please try again." }); }
  return undefined;
}

/** File → [{ title, bedrooms, … }] for checking. Admin only. */
export async function readDocument(file) {
  if (file.size > 3e6) throw new Error("The file is too large. At most 3 MB.");
  const type = file.type || ({ csv: "text/csv", txt: "text/plain", md: "text/markdown", pdf: "application/pdf" }[file.name.split(".").pop().toLowerCase()] || "");
  const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => no(new Error("The file could not be read.")); r.readAsDataURL(file); });
  const res = await fetch("/api/ai/extract", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}` }, body: JSON.stringify({ name: file.name, type: type === "application/vnd.ms-excel" ? "text/csv" : type, data }) }).catch(() => null), j = await res?.json().catch(() => null);
  if (!j?.ok) throw new Error(j?.message || "The document could not be read. Please try again.");
  return j.properties;
}

/* ---------- AI Center (admin) ---------- */
export const overview = (days) => call("ai_overview", { p_days: days });
export async function aiConfiguration() {
  const [s, modules, prices, limits, agents] = await Promise.all([read(supabase.from("ai_settings").select("config")), read(supabase.from("ai_modules").select("*").order("pos")), read(supabase.from("ai_prices").select("*").order("provider").order("model")), read(supabase.from("ai_user_limits").select("*")), read(supabase.from("agents").select("name,user_id").not("user_id", "is", null).order("name"))]);
  return { config: s[0]?.config, modules, prices, limits, agents };
}
export const saveSettings = (p) => call("ai_save_settings", { p });
export const saveModule = (m) => call("ai_save_module", { p_module: m.key, p_enabled: m.enabled, p_roles: m.roles, p_model: m.model || "", p_month_tokens: m.month_tokens ?? null });
export const savePrice = (p) => call("ai_save_price", { p_provider: p.provider, p_model: p.model, p_in: Number(p.in_usd), p_out: Number(p.out_usd) });
export const saveUserLimit = (user, day) => call("ai_save_user_limit", { p_user: user, p_day: day });
export const conversationList = () => call("ai_conversation_list");
export const events = () => read(supabase.from("system_events").select("*").order("created_at", { ascending: false }).limit(200));
export const reviews = () => read(supabase.from("ai_reviews").select("*").order("created_at", { ascending: false }).limit(200));
export const reviewsOf = (kind, ids) => read(supabase.from("ai_reviews").select("*").eq("kind", kind).in("entity_id", ids));
export const reviewDone = (id) => call("ai_review_done", { p_id: id });
export const approvals = () => read(supabase.from("ai_approvals").select("*").order("created_at", { ascending: false }).limit(200));
export const toolRuns = () => read(supabase.from("ai_tool_runs").select("*").order("id", { ascending: false }).limit(150));
export const usageRows = () => read(supabase.from("ai_usage").select("*").order("id", { ascending: false }).limit(150));
export const configLog = () => read(supabase.from("audit_logs").select("id,action,detail,created_at").like("action", "ai%").order("created_at", { ascending: false }).limit(100));
export async function testProviders() {
  const r = await fetch("/api/ai/chat", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}` }, body: JSON.stringify({ action: "test" }) }), j = await r.json().catch(() => null);
  if (!j?.ok) throw new Error(j?.message || "The test did not work."); return j.providers;
}
