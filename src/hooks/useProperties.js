import { useState, useEffect, useMemo } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import {
  getAllProperties,
  getPropertyBySlug,
  getHighDemandIds,
  getPropertyStages,
} from "../services/properties.js";
import { getPropertyFlags } from "../services/propertyFlags.js";

/** Module-level cache: the list is fetched once and shared everywhere. */
let _cache = null;
let _promise = null;
let _hotCache = null;
let _hotPromise = null;
let _stageCache = null;
let _stagePromise = null;
let _flagCache = null;
let _flagPromise = null;
const _flagListeners = new Set();
/** Call after a delegation / proposal / payment change so badges refresh. */
export function refreshPropertyStages() { _stageCache = null; _stagePromise = null; }
/** Admin changed a status / Rare find → every screen shows it at once. */
export function updatePropertyFlag(id, flag) {
  _flagCache = { ...(_flagCache || {}), [id]: { ...(_flagCache?.[id] || {}), ...flag } };
  _flagListeners.forEach((f) => f(_flagCache));
}

/* The list depends on WHO is signed in (database rules), so the cache is per user.
   It is also kept in the browser, so the next visit shows properties instantly
   while a fresh copy loads quietly in the background. */
let _cacheUser = null;
const LS_KEY = (uid) => `rb_props_v1_${uid}`;
function readStored(uid) {
  try { const s = localStorage.getItem(LS_KEY(uid)); return s ? JSON.parse(s) : null; } catch { return null; }
}
function writeStored(uid, data) {
  try {
    // drop other users' copies, keep only this user's
    Object.keys(localStorage).filter((k) => k.startsWith("rb_props_v1_") && k !== LS_KEY(uid)).forEach((k) => localStorage.removeItem(k));
    localStorage.setItem(LS_KEY(uid), JSON.stringify(data));
  } catch { /* storage full or blocked — fine */ }
}
/** Call after admin edits so the next screen reloads the list. */
export function refreshProperties() { _cache = null; _promise = null; }

/* An admin edit shows on every screen at once, without loading the whole list again. */
const _listListeners = new Set();
function setList(next) {
  _cache = next;
  if (_cacheUser) writeStored(_cacheUser, next);
  _listListeners.forEach((f) => f(next));
}
export function patchProperty(id, patch) {
  const list = _cache || (_cacheUser ? readStored(_cacheUser) : null);
  if (list) setList(list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
}
export function dropProperty(id) {
  const list = _cache || (_cacheUser ? readStored(_cacheUser) : null);
  if (list) setList(list.filter((p) => p.id !== id));
}

/** Load all properties with loading/error state (cached per signed-in user). */
export function useProperties() {
  const { user: authUser } = useAuth();
  const uid = authUser?.id || null;
  if (_cacheUser !== uid) { _cache = null; _promise = null; _cacheUser = uid; }
  const initial = _cache || (uid ? readStored(uid) : null);
  const [properties, setProperties] = useState(initial || []);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!uid) { setProperties([]); setLoading(false); return; } // guests see nothing
    if (_cache) { setProperties(_cache); setLoading(false); return; }
    const stored = readStored(uid);
    if (stored) { setProperties(stored); setLoading(false); } // instant, then refresh
    let active = true;
    _promise = _promise || getAllProperties().then((data) => {
      _cache = data;
      writeStored(uid, data);
      return data;
    });
    _promise
      .then((data) => active && setProperties(data))
      .catch((e) => { _promise = null; if (active && !stored) setError(e); })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [uid]);

  useEffect(() => {
    _listListeners.add(setProperties);
    return () => { _listListeners.delete(setProperties); };
  }, []);

  // Restricted agents: only their assigned properties exist for them.
  const { user, agent } = useAuth();

  // (old 2+-agents "High Demand" lookup retired — the live status below covers it)
  const hot = null;

  // Live status: Available → High Demand → Offered → Booked
  const [stages, setStages] = useState(_stageCache);
  useEffect(() => {
    if (!user || _stageCache) return;
    let active = true;
    _stagePromise = _stagePromise || getPropertyStages().then((m) => (_stageCache = m));
    _stagePromise.then((m) => active && setStages(m)).catch(() => {});
    return () => { active = false; };
  }, [user]);

  // Status set by the admin (Offered / Reserved / Sold out / Book for next year) + Rare find
  const [flags, setFlags] = useState(_flagCache);
  useEffect(() => {
    if (!user) return;
    let active = true;
    const on = (m) => active && setFlags(m);
    _flagListeners.add(on);
    if (!_flagCache) {
      _flagPromise = _flagPromise || getPropertyFlags().then((m) => (_flagCache = { ...m, ...(_flagCache || {}) }));
      _flagPromise.then(on).catch(() => { _flagPromise = null; });
    }
    return () => { active = false; _flagListeners.delete(on); };
  }, [user]);

  const visible = useMemo(() => {
    // Catalog is for signed-in users only — guests see nothing.
    if (!user) return [];
    const mark = (p) => {
      const f = flags && flags[p.id];
      const sale = f?.status || "available";
      // the admin's status wins; otherwise the live one (High Demand / Offered / Booked)
      const stage = sale !== "available" ? sale : (stages && stages[p.id]) || "available";
      return {
        ...p,
        stage,
        saleStatus: sale,
        rareFind: !!f?.rare && stage !== "reserved" && stage !== "sold" && stage !== "booked",
        notice: f?.notice || "", // short line from the admin, e.g. "High in demand"
        rareOn: !!f?.rare, // the admin's switch, even while it is not shown
        highDemand: !!(hot && hot.has(p.id)),
      };
    };
    if (agent?.restricted && Array.isArray(agent.allowedPropertyIds)) {
      const ok = new Set(agent.allowedPropertyIds);
      // _forceVisible: even if admin hid these from the public catalog,
      // the assigned (logged-in) agent still sees them.
      return properties
        .filter((p) => ok.has(p.id))
        .map((p) => mark({ ...p, _forceVisible: true }));
    }
    return properties.map(mark);
  }, [properties, user, agent, hot, stages, flags]);

  return { properties: visible, loading, error };
}

/** Load a single property by slug. */
/** The catalog list we already have: in memory, or the copy saved in this browser. */
let _storedCopy = null; // { uid, list }
function listCopy() {
  if (_cache) return _cache;
  if (!_cacheUser) return [];
  if (_storedCopy?.uid !== _cacheUser) _storedCopy = { uid: _cacheUser, list: readStored(_cacheUser) || [] };
  return _storedCopy.list;
}

export function useProperty(slug) {
  // Show the list copy instantly (if we have it), then swap in the full record.
  const fromList = () => listCopy().find((p) => p.slug === slug) || null;
  const [property, setProperty] = useState(fromList);
  const [loading, setLoading] = useState(() => !fromList());
  const [complete, setComplete] = useState(false); // true once the FULL record (all photos) is in
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    const quick = fromList();
    setProperty(quick);
    setLoading(!quick);
    setComplete(false);
    setError(null);
    // a server that never answers must not leave the page on "Loading…" forever
    const slow = new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 20000));
    Promise.race([getPropertyBySlug(slug), slow])
      .then((data) => {
        if (!active) return;
        // keep the list copy if the full record did not come (never blank an open page)
        setProperty(data || quick);
        setComplete(true);
      })
      .catch((e) => { if (active) { setError(e); setComplete(true); } })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [slug]);

  /** after an edit on the page itself */
  const patch = (changes) => setProperty((p) => (p ? { ...p, ...changes } : p));
  return { property, loading, error, complete, patch };
}
