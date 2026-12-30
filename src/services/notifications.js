/** The bell and the inbox. Agents read their own messages, the admin team shares theirs (database rules). */
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import { markNotificationRead } from "./booking.js";

const list = async () => { const { data, error } = await supabase.from("notifications").select("id,title,body,link,read_at,created_at").order("created_at", { ascending: false }).limit(150); if (error) throw error; return data; };
let rows = [], busy = null, timer = null;
const tell = new Set();
const set = (r) => { rows = r; tell.forEach((f) => f(r)); };
export function reloadNotifications() {
  if (!isSupabaseConfigured) return Promise.resolve();
  busy = busy || list().then((r) => set(r || [])).catch(() => {}).finally(() => { busy = null; });
  return busy;
}
/** One poll for all bells on the page. */
export function watchNotifications(fn) {
  tell.add(fn); fn(rows); reloadNotifications();
  if (!timer) timer = setInterval(() => { if (!document.hidden) reloadNotifications(); }, 30000);
  return () => { tell.delete(fn); if (!tell.size) { clearInterval(timer); timer = null; rows = []; } };
}
export async function readOne(id) { set(rows.map((n) => (n.id === id ? { ...n, read_at: n.read_at || new Date().toISOString() } : n))); try { await markNotificationRead(id); } catch { reloadNotifications(); } }
export async function readAll() {
  const ids = rows.filter((n) => !n.read_at).map((n) => n.id); if (!ids.length) return;
  const at = new Date().toISOString(); set(rows.map((n) => ({ ...n, read_at: n.read_at || at })));
  const { error } = await supabase.from("notifications").update({ read_at: at }).in("id", ids); if (error) reloadNotifications();
}
