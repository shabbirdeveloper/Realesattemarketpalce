import { useEffect, useRef, useState } from "react";
import { Search, Navigation, Loader2, X, Footprints, Car } from "lucide-react";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import { useAuth } from "../context/AuthContext.jsx";
import { loadLeaflet, geocode } from "./PropertyMap.jsx";

/**
 * Map under a property (Leaflet + OpenStreetMap, like the listings map).
 * The property is the gold house pin. Pick another place — a quick choice
 * (Congress Centre, stations, Promenade) or anything typed in — and the map
 * shows it with a line, the distance and about how long it takes on foot / by car,
 * plus a link for the exact route in Google Maps.
 * Falls back to a Google map of the address if the property has no map point.
 */
/* quick choices — fixed points (checked against OpenStreetMap), no lookup needed */
const PLACES = [
  ["Congress Centre", [46.8006, 9.8316]],
  ["Promenade", [46.7964, 9.8214]],
  ["Davos Platz station", [46.7918, 9.8210]],
  ["Davos Dorf station", [46.8096, 9.8415]],
];

/** Straight-line km between two points. */
function km(a, b) {
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]), dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
/** Roads are longer than a straight line (~1.3×); same speeds as the rest of the site. */
function times(straightKm) {
  const road = straightKm * 1.3;
  return {
    road,
    walk: Math.max(1, Math.round(road * 12)),
    drive: Math.max(1, Math.round(road * 2 + 1)),
  };
}

const HOUSE = '<span class="rb-pin"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/></svg></span>';
const DOT = '<span class="rb-dest"></span>';

function ensureCss() {
  if (document.getElementById("rb-locmap-css")) return;
  const st = document.createElement("style");
  st.id = "rb-locmap-css";
  st.textContent =
    ".rb-pin{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:#B8924A;border:2.5px solid #fff;box-shadow:0 2px 8px #0006}" +
    ".rb-pin svg{width:18px;height:18px}" +
    ".rb-dest{display:block;width:20px;height:20px;border-radius:50%;background:#1d5c4a;border:3px solid #fff;box-shadow:0 2px 8px #0006}";
  document.head.appendChild(st);
}

export default function PropertyLocationMap({ property, mapQuery }) {
  const { isAdmin } = useAuth();
  const box = useRef(null);
  const map = useRef(null);
  const destLayer = useRef(null);
  const [home, setHome] = useState(undefined); // [lat,lng] | null (none) | undefined (loading)
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [dest, setDest] = useState(null); // { name, at:[lat,lng] }
  const [err, setErr] = useState("");

  // 1) the property's own point: saved one, else look up the address once
  useEffect(() => {
    let off = false;
    (async () => {
      let pt = null;
      if (isSupabaseConfigured && property?.id) {
        const { data } = await supabase.from("property_geo").select("lat,lng,status").eq("property_id", property.id).maybeSingle();
        if (data?.status === "ok" && data.lat != null) pt = [Number(data.lat), Number(data.lng)];
      }
      // non-admins only ever send the address WITHOUT the house number (the same text they see)
      const look = isAdmin ? property?.address : mapQuery;
      if (!pt && look) {
        const hit = await geocode(/switzerland|schweiz/i.test(look) ? look : `${look}, Switzerland`).catch(() => null);
        if (hit) {
          pt = [hit.lat, hit.lng];
          // admins keep it (full address), so the listings map gets the pin too
          if (isAdmin && isSupabaseConfigured) {
            supabase.from("property_geo").upsert({ property_id: property.id, lat: hit.lat, lng: hit.lng, status: "ok", query: property.address }).then(() => {}, () => {});
          }
        }
      }
      if (!off) setHome(pt);
    })().catch(() => !off && setHome(null));
    return () => { off = true; };
  }, [property?.id, property?.address, isAdmin, mapQuery]);

  // 2) the map
  useEffect(() => {
    if (!home || !box.current || map.current) return;
    let off = false;
    loadLeaflet().then((L) => {
      if (off || !box.current) return;
      ensureCss();
      const m = L.map(box.current, { scrollWheelZoom: false }).setView(home, 15);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(m);
      L.marker(home, { icon: L.divIcon({ className: "", html: HOUSE, iconSize: [34, 34], iconAnchor: [17, 17] }), title: property.title }).addTo(m);
      destLayer.current = L.layerGroup().addTo(m);
      map.current = m;
      setTimeout(() => m.invalidateSize(), 60);
    }).catch(() => setHome(null));
    return () => { off = true; };
  }, [home, property?.title]);
  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);

  // 3) draw the chosen place
  useEffect(() => {
    const m = map.current, layer = destLayer.current, L = window.L;
    if (!m || !layer || !L) return;
    layer.clearLayers();
    if (!dest) { m.setView(home, 15); return; }
    L.polyline([home, dest.at], { color: "#1d5c4a", weight: 3, dashArray: "6 8" }).addTo(layer);
    L.marker(dest.at, { icon: L.divIcon({ className: "", html: DOT, iconSize: [20, 20], iconAnchor: [10, 10] }), title: dest.name })
      .bindTooltip(dest.name, { direction: "top", offset: [0, -10] }).addTo(layer);
    m.fitBounds(L.latLngBounds([home, dest.at]), { padding: [50, 50], maxZoom: 16 });
  }, [dest, home]);

  const find = async (label, query) => {
    if (!query.trim() || busy) return;
    setBusy(true);
    setErr("");
    try {
      const hit = await geocode(/davos|klosters|switzerland|schweiz/i.test(query) ? query : `${query}, Davos`);
      if (!hit) { setErr("This place was not found near Davos. Try another name or street."); setDest(null); }
      else setDest({ name: label || query.trim(), at: [hit.lat, hit.lng] });
    } catch {
      setErr("The place search is not available right now.");
    } finally {
      setBusy(false);
    }
  };

  // no point for this property → the Google map of the address (as before)
  if (home === null) {
    return (
      <div className="mt-[18px] h-[300px] overflow-hidden rounded-[20px] bg-mist md:h-[420px]">
        <iframe title={`Map of ${mapQuery}`} className="h-full w-full border-0" loading="lazy" referrerPolicy="no-referrer"
          src={`https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=16&output=embed`} />
      </div>
    );
  }

  const t = dest && home ? times(km(home, dest.at)) : null;
  const from = encodeURIComponent(mapQuery);
  const to = dest ? `${dest.at[0]},${dest.at[1]}` : "";

  return (
    <div className="mt-[18px]">
      {/* choose another place */}
      <form onSubmit={(e) => { e.preventDefault(); find("", q); }}
        className="mb-3 flex items-center gap-2 rounded-full border border-[#e0dbd0] bg-[#fcfbf7] py-1.5 pl-4 pr-1.5">
        <Search className="h-4 w-4 flex-none text-[#765920]" />
        <input value={q} onChange={(e) => setQ(e.target.value.slice(0, 120))} placeholder="Another place: a restaurant, hotel or street…"
          className="min-w-0 flex-1 border-0 bg-transparent text-[15px] outline-none focus:ring-0" aria-label="Find another place" />
        {q && <button type="button" onClick={() => { setQ(""); setDest(null); setErr(""); }} aria-label="Clear" className="grid h-8 w-8 place-items-center rounded-full text-charcoal/50 hover:bg-[#e7e2d7]"><X className="h-4 w-4" /></button>}
        <button type="submit" disabled={busy || !q.trim()}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-charcoal px-4 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}Show
        </button>
      </form>
      <div className="mb-3 flex flex-wrap gap-2">
        {PLACES.map(([label, at]) => (
          <button key={label} type="button" onClick={() => { setQ(""); setErr(""); setDest({ name: label, at }); }}
            aria-pressed={dest?.name === label}
            className={`h-[34px] rounded-full border px-[13px] text-[13.5px] font-semibold transition ${
              dest?.name === label ? "border-charcoal bg-charcoal text-white" : "border-[#b5ad9d] bg-white text-charcoal hover:border-charcoal"}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="relative h-[320px] overflow-hidden rounded-[20px] bg-mist md:h-[440px]">
        <div ref={box} className="absolute inset-0 z-0" aria-label={`Map of ${property.title}`} />
        {home === undefined && (
          <div className="absolute inset-0 grid place-items-center text-sm font-semibold text-charcoal/50"><Loader2 className="h-5 w-5 animate-spin" /></div>
        )}
      </div>

      {err && <p className="mt-2 text-sm font-semibold text-[#b42318]" role="alert">{err}</p>}
      {t && (
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-[16px] border border-[#e0dbd0] bg-[#fcfbf7] px-4 py-3">
          <span className="min-w-0"><b className="block text-[15px]">{dest.name}</b><small className="text-sm text-[#4b4740]">about {t.road.toFixed(1)} km</small></span>
          <span className="flex items-center gap-2"><Footprints className="h-5 w-5 text-[#765920]" /><b className="text-[15px]">{t.walk} min</b><small className="text-[13px] text-[#4b4740]">walking</small></span>
          <span className="flex items-center gap-2"><Car className="h-5 w-5 text-[#765920]" /><b className="text-[15px]">{t.drive} min</b><small className="text-[13px] text-[#4b4740]">by car</small></span>
          <a href={`https://www.google.com/maps/dir/?api=1&origin=${from}&destination=${to}&travelmode=walking`} target="_blank" rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1.5 text-sm font-semibold text-[#765920] hover:underline">
            <Navigation className="h-4 w-4" /> Exact route in Google Maps
          </a>
        </div>
      )}
      <p className="mt-2 text-xs text-[#8a8478]">Times are approximate. Map © OpenStreetMap.</p>
    </div>
  );
}
