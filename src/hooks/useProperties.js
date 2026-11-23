import { useState, useEffect } from "react";
import {
  getAllProperties,
  getPropertyBySlug,
} from "../services/properties.js";

/** Module-level cache: the list is fetched once and shared everywhere. */
let _cache = null;
let _promise = null;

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

  return { properties, loading, error };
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
