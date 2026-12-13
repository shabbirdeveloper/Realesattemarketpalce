import { useEffect, useMemo, useRef, useState } from "react";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";

/*
 * Map of properties with one pin each (Leaflet + OpenStreetMap, both free).
 * Points come from public.property_geo, filled once by
 * scripts/geocode-properties.mjs, so no address is looked up on page load.
 * Leaflet is loaded from the CDN the first time a map is shown, pinned to
 * one version with integrity hashes.
 */
const LEAFLET_CSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
const LEAFLET_CSS_SRI = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";
const LEAFLET_JS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
const LEAFLET_JS_SRI = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";
const DAVOS = [46.7955, 9.83];

let leafletPromise = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = LEAFLET_CSS;
    css.integrity = LEAFLET_CSS_SRI;
    css.crossOrigin = "";
    document.head.appendChild(css);
    const js = document.createElement("script");
    js.src = LEAFLET_JS;
    js.integrity = LEAFLET_JS_SRI;
    js.crossOrigin = "";
    js.async = true;
    js.onload = () => resolve(window.L);
    js.onerror = () => { leafletPromise = null; reject(new Error("Map library failed to load")); };
    document.head.appendChild(js);
  });
  return leafletPromise;
}

let geoCache = null; // { [property_id]: [lat, lng] } — one read per visit
async function loadPoints() {
  if (geoCache) return geoCache;
  if (!isSupabaseConfigured) return {};
  const { data, error } = await supabase
    .from("property_geo")
    .select("property_id,lat,lng")
    .eq("status", "ok")
    .limit(5000);
  if (error) throw error;
  geoCache = Object.fromEntries((data || []).map((r) => [r.property_id, [r.lat, r.lng]]));
  return geoCache;
}

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export default function PropertyMap({ properties, showPrice = false, className = "" }) {
  const boxRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const [points, setPoints] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let off = false;
    Promise.all([loadLeaflet(), loadPoints()])
      .then(([, pts]) => { if (!off) setPoints(pts); })
      .catch((e) => {
        if (off) return;
        // Missing table = the SQL for map points has not been run yet
        setError(/property_geo|relation|schema cache/i.test(e?.message || "")
          ? "Map points are not set up yet."
          : "The map could not load. Please try again.");
      });
    return () => { off = true; };
  }, []);

  const placed = useMemo(
    () => (points ? properties.filter((p) => points[p.id]) : []),
    [points, properties]
  );

  // create the map once
  useEffect(() => {
    if (!points || !boxRef.current || mapRef.current) return;
    const L = window.L;
    const map = L.map(boxRef.current, { scrollWheelZoom: false }).setView(DAVOS, 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
  }, [points]);

  // redraw pins whenever the filtered list changes
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    const L = window.L;
    layer.clearLayers();
    const icon = L.divIcon({
      className: "",
      html: '<span style="display:block;width:16px;height:16px;border-radius:50%;background:#B8924A;border:3px solid #fff;box-shadow:0 1px 6px #0006"></span>',
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
    for (const p of placed) {
      const price = showPrice && p.price ? `<div style="margin-top:2px;color:#555">${esc(p.price)}</div>` : "";
      const code = p.vendorCode ? `<span style="font-size:11px;color:#777"> · ${esc(p.vendorCode)}</span>` : "";
      L.marker(points[p.id], { icon, title: p.title })
        .bindPopup(
          `<a href="/property/${encodeURIComponent(p.slug)}" style="font-weight:700;color:#1a1a1a">${esc(p.title)}</a>${code}` +
          `<div style="color:#555">${esc(p.location || "")}</div>${price}`
        )
        .addTo(layer);
    }
    if (placed.length) {
      map.fitBounds(L.latLngBounds(placed.map((p) => points[p.id])), { padding: [30, 30], maxZoom: 16 });
    }
    setTimeout(() => map.invalidateSize(), 50);
  }, [placed, points, showPrice]);

  const missing = properties.length - placed.length;
  return (
    <div className={className}>
      {error ? (
        <div className="grid h-[520px] place-items-center rounded-[20px] bg-mist px-6 text-center font-medium text-charcoal/60">
          {error}
        </div>
      ) : (
        <div ref={boxRef} className="relative z-0 h-[min(640px,70vh)] min-h-[420px] overflow-hidden rounded-[20px] bg-mist" aria-label="Map of properties" />
      )}
      {points && !error && missing > 0 && (
        <p className="mt-2 text-sm text-charcoal/50">
          {missing} of {properties.length} {properties.length === 1 ? "property has" : "properties have"} no map point yet.
        </p>
      )}
    </div>
  );
}
