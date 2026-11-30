import { useState, useEffect, useMemo } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import {
  getAllProperties,
  getPropertyBySlug,
  getHighDemandIds,
  getPropertyStages,
} from "../services/properties.js";

/** Module-level cache: the list is fetched once and shared everywhere. */
let _cache = null;
let _promise = null;
let _hotCache = null;
let _hotPromise = null;
let _stageCache = null;
let _stagePromise = null;
/** Call after a delegation / proposal / payment change so badges refresh. */
export function refreshPropertyStages() { _stageCache = null; _stagePromise = null; }

/** Load all properties with loading/error state (cached). */
export function useProperties() {
  const [properties, setProperties] = useState(_cache || []);
  const [loading, setLoading] = useState(!_cache);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (_cache) return; // already loaded — instant
    let active = true;
    _promise = _promise || getAllProperties().then((data) => { _cache = data; return data; });
    _promise
      .then((data) => active && setProperties(data))
      .catch((e) => { _promise = null; if (active) setError(e); })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  // Restricted agents: only their assigned properties exist for them.
  const { user, agent } = useAuth();

  // "High Demand" — properties reserved by 2+ different agents.
  const [hot, setHot] = useState(_hotCache);
  useEffect(() => {
    if (!user || _hotCache) return;
    let active = true;
    _hotPromise = _hotPromise || getHighDemandIds().then((ids) => (_hotCache = new Set(ids)));
    _hotPromise.then((s) => active && setHot(s)).catch(() => {});
    return () => { active = false; };
  }, [user]);

  // Live status: Available → High Demand → Offered → Booked
  const [stages, setStages] = useState(_stageCache);
  useEffect(() => {
    if (!user || _stageCache) return;
    let active = true;
    _stagePromise = _stagePromise || getPropertyStages().then((m) => (_stageCache = m));
    _stagePromise.then((m) => active && setStages(m)).catch(() => {});
    return () => { active = false; };
  }, [user]);

  const visible = useMemo(() => {
    // Catalog is for signed-in users only — guests see nothing.
    if (!user) return [];
    const mark = (p) => ({
      ...p,
      stage: (stages && stages[p.id]) || "available",
      highDemand: !!(hot && hot.has(p.id)),
    });
    if (agent?.restricted && Array.isArray(agent.allowedPropertyIds)) {
      const ok = new Set(agent.allowedPropertyIds);
      // _forceVisible: even if admin hid these from the public catalog,
      // the assigned (logged-in) agent still sees them.
      return properties
        .filter((p) => ok.has(p.id))
        .map((p) => mark({ ...p, _forceVisible: true }));
    }
    return properties.map(mark);
  }, [properties, user, agent, hot, stages]);

  return { properties: visible, loading, error };
}

/** Load a single property by slug. */
export function useProperty(slug) {
  const [property, setProperty] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setProperty(null);
    getPropertyBySlug(slug)
      .then((data) => active && setProperty(data))
      .catch((e) => active && setError(e))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [slug]);

  return { property, loading, error };
}
