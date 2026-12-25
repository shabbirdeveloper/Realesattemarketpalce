import { useCallback, useEffect, useState } from "react";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import { useAuth } from "../context/AuthContext.jsx";
import { addDays, nightsOf, today } from "../utils/homes.js";

/* Sent offers: who got which properties, until when the offer is valid, and when to follow up.
   Table public.sent_offers (supabase/schema_offers_fix29.sql). Until that SQL is run,
   the list is kept in this browser, so nothing is lost. */

export const VALID_DAYS = 7;
const KEY = (uid) => `rb_sent_offers_v1_${uid}`;
let cache = null; // { uid, list, local }
let loading = null;
const listeners = new Set();
const emit = () => listeners.forEach((f) => f(cache?.list || []));

const fromRow = (r) => ({
  id: r.id, who: r.client_name || "", to: r.sent_to || "", via: r.via, ids: r.property_ids || [],
  from: r.date_from, until: r.date_to, guests: r.guests || 0, country: r.country || "",
  at: r.sent_on, fu: r.followed_on, s: r.status, del: r.delegation_id,
});
const toRow = (o) => {
  const map = { who: "client_name", to: "sent_to", via: "via", ids: "property_ids", from: "date_from", until: "date_to", country: "country", at: "sent_on", fu: "followed_on", s: "status", del: "delegation_id" };
  const row = {};
  for (const [k, col] of Object.entries(map)) if (k in o) row[col] = o[k] ?? (["who", "to", "country"].includes(k) ? "" : null);
  if ("guests" in o) row.guests = o.guests || null;
  return row;
};
const readLocal = (uid) => { try { const v = JSON.parse(localStorage.getItem(KEY(uid)) || "[]"); return Array.isArray(v) ? v.filter((o) => o && o.id && Array.isArray(o.ids)) : []; } catch { return []; } };
const writeLocal = () => { if (cache?.local) try { localStorage.setItem(KEY(cache.uid), JSON.stringify(cache.list.slice(0, 300))); } catch { /* storage blocked */ } };
const notSetUp = (e) => /sent_offers|relation|schema cache/i.test(e?.message || "");

async function load(uid) {
  if (!isSupabaseConfigured) { cache = { uid, list: readLocal(uid), local: true }; return; }
  const { data, error } = await supabase.from("sent_offers").select("*").order("created_at", { ascending: false }).limit(500);
  if (error) {
    if (!notSetUp(error)) throw error;
    cache = { uid, list: readLocal(uid), local: true };
    return;
  }
  cache = { uid, list: (data || []).map(fromRow), local: false };
}

async function ensure(uid) {
  if (cache?.uid === uid) return;
  if (loading?.uid !== uid) loading = { uid, p: load(uid).finally(() => { loading = null; }) };
  await loading.p;
}

/** { offers, add, update, remove } of the signed-in agent or admin. */
export function useSentOffers() {
  const { user, role } = useAuth();
  const uid = user && (role === "agent" || role === "admin") ? user.id : null;
  const [offers, setOffers] = useState(cache?.uid === uid ? cache.list : null);
  useEffect(() => {
    if (!uid) { setOffers([]); return; }
    listeners.add(setOffers);
    ensure(uid).then(emit).catch((e) => { console.error("[offers]", e.message || e); setOffers([]); });
    return () => listeners.delete(setOffers);
  }, [uid]);

  const add = useCallback(async (o) => {
    if (!uid) return null;
    await ensure(uid);
    const full = { at: today(), s: "wait", fu: null, del: null, ...o };
    let saved;
    if (cache.local) saved = { ...full, id: `o${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}` };
    else {
      const { data, error } = await supabase.from("sent_offers").insert(toRow(full)).select("*").single();
      if (error) throw error;
      saved = fromRow(data);
    }
    cache = { ...cache, list: [saved, ...cache.list] };
    writeLocal(); emit();
    return saved;
  }, [uid]);

  const update = useCallback(async (id, patch) => {
    if (!uid) return;
    await ensure(uid);
    if (!cache.local) {
      const { error } = await supabase.from("sent_offers").update(toRow(patch)).eq("id", id);
      if (error) throw error;
    }
    cache = { ...cache, list: cache.list.map((x) => (x.id === id ? { ...x, ...patch } : x)) };
    writeLocal(); emit();
  }, [uid]);

  const remove = useCallback(async (id) => {
    if (!uid) return;
    await ensure(uid);
    if (!cache.local) {
      const { error } = await supabase.from("sent_offers").delete().eq("id", id);
      if (error) throw error;
    }
    cache = { ...cache, list: cache.list.filter((x) => x.id !== id) };
    writeLocal(); emit();
  }, [uid]);

  return { offers, add, update, remove };
}

export const offerEnd = (o) => addDays(o.at, VALID_DAYS);
export const daysLeft = (o) => nightsOf(today(), offerEnd(o));
/** Follow up 3 days after the last contact, or on the last two days; never twice on one day. */
export function isDue(o) {
  const t = today();
  if (o.s !== "wait" || daysLeft(o) < 0 || o.fu === t) return false;
  const lastDay = o.fu || o.at;
  return nightsOf(lastDay, t) >= 3 || (daysLeft(o) <= 1 && lastDay < t);
}
const keyOf = (s) => (/@/.test(s) ? s.trim().toLowerCase() : s.replace(/\D/g, "").replace(/^00/, ""));
/** What this client already received: Map property → last day it was sent. */
export function sentBefore(offers, to, who) {
  const m = new Map(), k = keyOf(to || ""), w = (who || "").trim().toLowerCase();
  (offers || []).forEach((o) => {
    if (!((k.length > 5 && keyOf(o.to) === k) || (w.length > 2 && o.who.trim().toLowerCase() === w))) return;
    o.ids.forEach((id) => { if (!m.has(id) || m.get(id) < o.at) m.set(id, o.at); });
  });
  return m;
}
