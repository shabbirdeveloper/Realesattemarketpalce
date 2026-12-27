import { useEffect, useMemo, useRef, useState } from "react";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import { useAuth } from "../context/AuthContext.jsx";
import { imgUrl } from "../utils/media.js";
import { locate, wrongPoint, isChecked, CHECKED, STREET_ONLY, NONE } from "../utils/locate.js";

/*
 * Map of properties with one pin each (Leaflet + OpenStreetMap, both free).
 * Points come from public.property_geo, filled once (by an admin with the
 * "Find map points" button below, or by scripts/geocode-properties.mjs),
 * so no address is looked up on an ordinary page load.
 * Leaflet is loaded from the CDN the first time a map is shown, pinned to
 * one version with integrity hashes.
 */
const LEAFLET_CSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
const LEAFLET_CSS_SRI = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";
const LEAFLET_JS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
const LEAFLET_JS_SRI = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";
const DAVOS = [46.7955, 9.83];

let leafletPromise = null;
export function loadLeaflet() {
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

// { ok: { [property_id]: [lat, lng] }, tried: Set<property_id>, sure: Set (checked or set by hand; admins only) } — one read per visit
let geoCache = null;
/** A point was changed on a property page: read the points again next time. */
export const forgetPoints = () => { geoCache = null; };
async function loadPoints(force = false, admin = false) {
  if (geoCache && !force) return geoCache;
  if (!isSupabaseConfigured) return { ok: {}, tried: new Set(), sure: new Set() };
  // the API returns at most 1000 rows per request → read page by page
  const data = [];
  for (let from = 0; from < 20000; from += 1000) {
    const { data: rows, error } = await supabase
      .from("property_geo")
      .select(admin ? "property_id,lat,lng,status,query" : "property_id,lat,lng,status")
      .order("property_id", { ascending: true })
      .range(from, from + 999);
    if (error) throw error;
    data.push(...(rows || []));
    if (!rows || rows.length < 1000) break;
  }
  const ok = {};
  const tried = new Set(), sure = new Set();
  for (const r of data) {
    tried.add(r.property_id);
    if (isChecked(r.query)) sure.add(r.property_id);
    if (r.status === "ok" && r.lat != null && r.lng != null) ok[r.property_id] = [r.lat, r.lng];
  }
  geoCache = { ok, tried, sure };
  return geoCache;
}

/* ---------- one-time address lookup (admin only) ---------- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Davos / Prättigau area: keeps results near the listings
const VIEWBOX = "9.55,46.95,10.05,46.60";
export async function geocode(q) {
  const u = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ch&viewbox=${VIEWBOX}&bounded=1&q=${encodeURIComponent(q)}`;
  const r = await fetch(u, { headers: { Accept: "application/json" } });
  if (!r.ok) return null;
  const j = await r.json();
  return Array.isArray(j) && j[0] ? { lat: +j[0].lat, lng: +j[0].lon } : null;
}
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export default function PropertyMap({ properties, showPrice = false, className = "" }) {
  const { isAdmin } = useAuth();
  const [geo, setGeo] = useState(null); // { ok, tried }
  const [run, setRun] = useState(null); // { done, total, failed: [] } while / after finding points
  const boxRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState(""); // the real reason, shown small under the message
  const points = geo?.ok || null;

  useEffect(() => {
    let off = false;
    (async () => {
      try {
        await loadLeaflet();
      } catch (e) {
        if (off) return;
        setError("The map could not load. Please try again.");
        setDetail(e?.message || "map library");
        return;
      }
      // the pins: try twice, then still show the map (without pins) and say why
      let g = null;
      let err = null;
      for (let t = 0; t < 2 && !g; t++) {
        try { g = await loadPoints(false, isAdmin); } catch (e) { err = e; await sleep(1200); }
      }
      if (off) return;
      if (g) { setGeo(g); return; }
      const msg = err?.message || "";
      if (/property_geo|relation|schema cache/i.test(msg)) {
        // Missing table = the SQL for map points has not been run yet
        setError("Map points are not set up yet.");
        setDetail(msg);
      } else {
        setGeo({ ok: {}, tried: new Set(), sure: new Set(), failed: true });
        setDetail(msg || "the map points could not be read");
      }
    })();
    return () => { off = true; };
  }, [isAdmin]);

  const placed = useMemo(
    () => (points ? properties.filter((p) => points[p.id] && !wrongPoint([points[p.id][1], points[p.id][0]], p.address)) : []),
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
    // house pin (gold circle, white house); grows a little on hover
    if (!document.getElementById("rb-map-css")) {
      const st = document.createElement("style");
      st.id = "rb-map-css";
      st.textContent =
        ".rb-pin{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:#B8924A;border:2.5px solid #fff;box-shadow:0 2px 8px #0006;transition:transform .15s,background .15s}" +
        ".rb-pin svg{width:16px;height:16px}" +
        ".leaflet-marker-icon:hover .rb-pin{transform:scale(1.25);background:#1a1a1a}" +
        ".leaflet-marker-icon:hover{z-index:10000!important}" +
        ".rb-tip.leaflet-tooltip{padding:0;border:0;border-radius:14px;overflow:hidden;box-shadow:0 10px 30px #0005;background:#fcfbf7;color:#1a1a1a;font-family:inherit;opacity:1!important}" +
        ".rb-tip.leaflet-tooltip:before{display:none}";
      document.head.appendChild(st);
    }
    const icon = L.divIcon({
      className: "",
      html: '<span class="rb-pin"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/></svg></span>',
      iconSize: [30, 30],
      iconAnchor: [15, 15],
    });
    const n = (v) => (Number(v) > 0 ? v : null);
    for (const p of placed) {
      const price = showPrice && p.price ? `<div style="margin-top:2px;color:#555">${esc(p.price)}</div>` : "";
      const code = p.vendorCode ? `<span style="font-size:11px;color:#777"> · ${esc(p.vendorCode)}</span>` : "";
      // hover card: photo, name, code, beds / baths / guests
      const photo = p.gallery?.[0] ? imgUrl(p.gallery[0], 320) : "";
      const facts = [n(p.bedrooms) && `${p.bedrooms} bed`, n(p.bathrooms) && `${p.bathrooms} bath`, n(p.maxGuests) && `${p.maxGuests} guests`].filter(Boolean).join(" · ");
      const tip =
        `<div style="width:220px">` +
        (photo ? `<img src="${esc(photo)}" alt="" style="display:block;width:220px;height:130px;object-fit:cover">` : "") +
        `<div style="padding:9px 11px 10px;white-space:normal">` +
        `<div style="font-weight:700;font-size:13.5px;line-height:1.25">${esc(p.title)}</div>` +
        `<div style="margin-top:2px;font-size:12px;color:#625d54">${esc(p.location || "")}${p.vendorCode ? " · " + esc(p.vendorCode) : ""}</div>` +
        (facts ? `<div style="margin-top:4px;font-size:12px;font-weight:600">${esc(facts)}</div>` : "") +
        (showPrice && p.price ? `<div style="margin-top:2px;font-size:12px;color:#765920;font-weight:700">${esc(p.price)}</div>` : "") +
        `</div></div>`;
      L.marker(points[p.id], { icon, riseOnHover: true })
        .bindTooltip(tip, { direction: "top", offset: [0, -16], opacity: 1, className: "rb-tip" })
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
  const untried = geo ? properties.filter((p) => !geo.sure?.has(p.id)) : []; // not checked against the address register yet
  const notFound = geo ? properties.filter((p) => geo.tried.has(p.id) && !geo.ok[p.id]) : [];

  // Admin: check each address once in the Swiss address register and store the exact house.
  // Points set by hand are never touched; a point is only replaced by a better one.
  const findPoints = async () => {
    const todo = untried;
    const failed = [];
    setRun({ done: 0, total: todo.length, failed });
    for (let i = 0; i < todo.length; i++) {
      const p = todo[i];
      const old = geo.ok[p.id];
      const keep = old && !wrongPoint([old[1], old[0]], p.address);
      const hit = await locate(p.address, p.title, p.location).catch(() => null);
      await sleep(1100); // the place search allows one question per second
      const text = p.address || p.title || "", house = hit?.level === "house";
      const at = house || (hit && !keep) ? [hit.at[1], hit.at[0]] : keep ? old : [null, null];
      const { error: e } = await supabase.from("property_geo").upsert({
        property_id: p.id, lat: at[0], lng: at[1], status: at[0] == null ? "not_found" : "ok",
        query: `${house ? CHECKED : at[0] == null ? NONE : STREET_ONLY}${text}`,
      });
      if (e || (!hit && !keep)) failed.push(p);
      setRun({ done: i + 1, total: todo.length, failed: [...failed] });
    }
    const g = await loadPoints(true, true).catch(() => null);
    if (g) setGeo(g);
    setRun((r) => (r ? { ...r, finished: true } : r));
  };
  return (
    <div className={className}>
      {error ? (
        <div className="grid h-[520px] place-items-center rounded-[20px] bg-mist px-6 text-center font-medium text-charcoal/60">
          {error}
        </div>
      ) : (
        <div ref={boxRef} className="relative z-0 h-[min(640px,70vh)] min-h-[420px] overflow-hidden rounded-[20px] bg-mist" aria-label="Map of properties" />
      )}
      {error && detail && <p className="mt-2 break-words text-xs text-charcoal/45">Details: {detail}</p>}
      {geo?.failed && (
        <p className="mt-2 break-words text-sm text-charcoal/60">
          The pins could not be loaded. Please reload the page. <span className="text-xs text-charcoal/45">Details: {detail}</span>
        </p>
      )}
      {points && !error && !geo?.failed && missing > 0 && (
        <p className="mt-2 text-sm text-charcoal/50">
          {missing} of {properties.length} {properties.length === 1 ? "property has" : "properties have"} no map point yet.
        </p>
      )}

      {isAdmin && error === "Map points are not set up yet." && (
        <p className="mt-2 text-sm text-charcoal/60">
          Admin: run supabase/schema_map_fix20.sql once in the Supabase SQL Editor, then reload this page.
        </p>
      )}

      {isAdmin && geo && !geo.failed && !error && (untried.length > 0 || run) && (
        <div className="mt-3 rounded-[14px] border border-[#e0dbd0] bg-[#fcfbf7] px-4 py-3 text-sm">
          {!run && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>Admin: {untried.length} {untried.length === 1 ? "property is" : "properties are"} not checked with the Swiss address register yet. Pins move to the exact house where the address has a house number. It takes about {Math.ceil((untried.length * 1.2) / 60)} min; keep this page open.</span>
              <button type="button" onClick={findPoints} className="rounded-full bg-charcoal px-4 py-2 font-bold text-white hover:bg-gold">
                Check all pins
              </button>
            </div>
          )}
          {run && !run.finished && <span>Checking the pins… {run.done} of {run.total}</span>}
          {run?.finished && <span>Done: {run.total - run.failed.length} on the map, {run.failed.length} could not be placed.</span>}
        </div>
      )}

      {isAdmin && geo && !geo.failed && !error && notFound.length > 0 && (
        <details className="mt-2 text-sm text-charcoal/60">
          <summary className="cursor-pointer">{notFound.length} {notFound.length === 1 ? "address" : "addresses"} could not be placed. Open the property and use “Set the exact point”.</summary>
          <ul className="mt-1 list-disc pl-5">
            {notFound.map((p) => <li key={p.id}>{p.title} — {p.address || "no address"}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
