import { useEffect, useMemo, useRef, useState } from "react";
import { Search, Navigation, Loader2, X, MapPin, Crosshair, Pause, Play } from "lucide-react";
import { CarIcon, WalkIcon } from "./PropertyIcons.jsx";
import { supabase, isSupabaseConfigured } from "../lib/supabase.js";
import { useAuth } from "../context/AuthContext.jsx";
import { geocode, forgetPoints } from "./PropertyMap.jsx";
import { imgUrl } from "../utils/media.js";
import { maskAddress } from "../utils/address.js";
import { locate, wrongPoint, BY_HAND, CHECKED, STREET_ONLY } from "../utils/locate.js";
import { nearbyDistance } from "../utils/nearby.js";
import { PLACES, km, trip, townPoint, parseKm, kmText, minText } from "../utils/mapRoute.js";
import { close3d, keepAbove, loadMapLibre, mapStyle, markHouse, open3d, showPhoto } from "../utils/mapEngine.js";

/**
 * "Where you'll be": the Swiss map (swisstopo) in the site's colours with the property,
 * the way to Davos and to Klosters, and a list of distances. Pick a place in the list,
 * or type one, and the map shows only that way.
 * The property is the round photo with its name; every line carries its kilometres.
 * No exact point yet → the middle of the town is shown and named as approximate; an admin
 * can put the pin on the right house.
 * "3D" lays the aerial photo over the mountains, with all buildings and the property's own in gold.
 * No WebGL / no network → the Google map as before.
 */
const HOUSE = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/></svg>';
const FIRST = ["congress", "klosters"];

/** The property: its photo (or a house) with the name under it. */
function homePin(property, exact, up, tall) {
  const el = document.createElement("div");
  el.className = `rb-home${exact ? "" : " area"}${up ? " up" : ""}${tall ? " tall" : ""}`; // tall: on a pole in 3D, so its building stays visible
  const face = document.createElement("span");
  const src = exact && property.gallery?.[0] ? imgUrl(property.gallery[0], 200) : "";
  if (src) {
    const img = document.createElement("img");
    img.alt = "";
    img.onerror = () => { face.innerHTML = HOUSE; };
    img.src = src;
    face.append(img);
  } else face.innerHTML = HOUSE;
  const name = document.createElement("b");
  name.textContent = property.title || "This property";
  el.append(face, name);
  if (!exact) { const i = document.createElement("i"); i.textContent = "approximate area"; name.append(i); }
  return el;
}
/** Kilometres written on the line. */
function badge(text) {
  const el = document.createElement("div");
  el.className = "rb-km";
  el.textContent = text;
  return el;
}
/** The spot halfway along a line. */
function middle(line) {
  const part = line.slice(1).map((p, i) => km(line[i], p));
  let left = part.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < part.length; i++) {
    if (left <= part[i]) { const t = part[i] ? left / part[i] : 0; return [0, 1].map((n) => line[i][n] + t * (line[i + 1][n] - line[i][n])); }
    left -= part[i];
  }
  return line[line.length - 1];
}

/** Marker element with a name and a distance (text only, never HTML from outside). */
function pill(name, text, side) {
  const el = document.createElement("div");
  el.className = `rb-place ${side}`;
  const card = document.createElement("span"), b = document.createElement("b"), i = document.createElement("i");
  b.textContent = name;
  i.textContent = text;
  card.append(b, i);
  el.append(document.createElement("em"), card);
  return el;
}

export default function PropertyLocationMap({ property, mapQuery, compact = false }) {
  const { isAdmin } = useAuth();
  const box = useRef(null);
  const map = useRef(null);
  const marks = useRef([]);
  const pinRef = useRef(null);
  const [home, setHome] = useState(undefined); // { at: [lng, lat], exact, street } | undefined while loading
  const [ready, setReady] = useState(false);
  const [broken, setBroken] = useState(false);
  const [kind, setKind] = useState("map"); // map | photo | 3d
  const [deep, setDeep] = useState(false); // the 3D view is open
  const [spin, setSpin] = useState(false); // the camera circles the property
  const turnNext = useRef(false); // circle as soon as the camera is back at the property
  const [gold, setGold] = useState(false); // its building was found
  const [pick, setPick] = useState(null); // place id | "typed" | null = Davos and Klosters
  const [typed, setTyped] = useState(null); // { id, name, short, at }
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [move, setMove] = useState(null); // admin moves the pin: [lng, lat]
  const [saving, setSaving] = useState(false);

  // 1) the property's own point: saved one, else look up the address once, else the town
  useEffect(() => {
    let off = false;
    setHome(undefined);
    setPick(null);
    setMove(null);
    (async () => {
      let pt = null, street = false;
      if (isSupabaseConfigured && property?.id) {
        const { data } = await supabase.from("property_geo").select(isAdmin ? "lat,lng,status,query" : "lat,lng,status").eq("property_id", property.id).maybeSingle();
        if (data?.status === "ok" && data.lat != null) { pt = [Number(data.lng), Number(data.lat)]; street = String(data.query || "").startsWith(STREET_ONLY); }
      }
      // a point that only came from the word "Davos" is not the house
      if (pt && !wrongPoint(pt, property?.address)) return { at: pt, exact: true, street };
      // non-admins only ever send the texts WITHOUT the house number (the same they see)
      const say = (t) => (isAdmin ? t : maskAddress(t));
      const hit = await locate(say(property?.address), say(property?.title), property?.location);
      if (!hit) return null;
      // admins keep an exact house, so the listings map gets the pin too
      if (isAdmin && isSupabaseConfigured && hit.level === "house") {
        supabase.from("property_geo").upsert({ property_id: property.id, lat: hit.at[1], lng: hit.at[0], status: "ok", query: `${CHECKED}${property.address || property.title}` }).then(forgetPoints, () => {});
      }
      return { at: hit.at, exact: true, street: hit.level === "street" };
    })().catch(() => null).then((h) => {
      if (!off) setHome(h || { at: townPoint(property?.title, property?.location, property?.address, mapQuery), exact: false });
    });
    return () => { off = true; };
  }, [property?.id, property?.address, property?.title, property?.location, isAdmin, mapQuery]);

  // 2) distances: a km saved on the property wins, so the page never shows two different numbers
  const rows = useMemo(() => {
    if (!home) return [];
    return [...PLACES, ...(typed ? [typed] : [])].map((p) => {
      const saved = p.word ? parseKm(nearbyDistance(property?.nearbyPlaces, p.word) || (p.word === "congress" ? property?.distanceFromCityCenter : "")) : null;
      return { ...p, ...trip(home.at, p, saved) };
    });
  }, [home, typed, property?.nearbyPlaces, property?.distanceFromCityCenter]);
  const chosen = rows.find((r) => r.id === pick) || null;

  // 3) the map itself, once
  const started = !!home;
  useEffect(() => {
    if (!started || broken || !box.current) return undefined;
    let off = false, m = null;
    const slow = setTimeout(() => { if (!off && !map.current) setBroken(true); }, 15000);
    Promise.all([loadMapLibre(), mapStyle()]).then(([L, style]) => {
      if (off || !box.current) return;
      m = new L.Map({
        container: box.current, style, center: home.at, zoom: 11, minZoom: 7, maxZoom: 18.5,
        cooperativeGestures: true, attributionControl: { compact: false }, dragRotate: false, pitchWithRotate: false,
      });
      m.touchZoomRotate.disableRotation(); m.touchPitch.disable();
      m.addControl(new L.NavigationControl({ showCompass: false }), "bottom-right");
      m.on("load", () => {
        if (off) return;
        const names = m.getStyle().layers.find((l) => l.type === "symbol")?.id;
        m.addSource("way", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        const round = { "line-cap": "round", "line-join": "round" };
        m.addLayer({ id: "way-edge", type: "line", source: "way", layout: round, paint: { "line-color": "#fff", "line-width": 9, "line-opacity": 0.95 } }, names);
        m.addLayer({ id: "way-line", type: "line", source: "way", filter: ["==", ["get", "road"], true], layout: round, paint: { "line-color": "#b8924a", "line-width": 5 } }, names);
        m.addLayer({ id: "way-dots", type: "line", source: "way", filter: ["==", ["get", "road"], false], layout: round, paint: { "line-color": "#b8924a", "line-width": 5, "line-dasharray": [0.1, 1.9] } }, names);
        clearTimeout(slow);
        map.current = m;
        setReady(true);
      });
    }).catch(() => { if (!off) setBroken(true); });
    return () => { off = true; clearTimeout(slow); setReady(false); setDeep(false); setSpin(false); setKind("map"); map.current = null; m?.remove(); };
    // the map is made once; a new point only moves it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, broken]);

  // 4) pins, lines and view
  useEffect(() => {
    const m = map.current, L = window.maplibregl;
    if (!ready || !m || !home || move) return;
    marks.current.forEach((x) => x.remove());
    marks.current = [];
    const show = chosen ? [chosen] : rows.filter((r) => FIRST.includes(r.id));
    const all = [home.at, ...show.flatMap((r) => r.line)];
    const b = all.reduce((x, p) => x.extend(p), new L.LngLatBounds(home.at, home.at));
    const wide = !compact && box.current.clientWidth > 760;
    // room for the names: each on the side away from the property, its own name above it when a line goes south
    const sideOf = (r) => (r.at[0] >= home.at[0] - 0.0005 ? "right" : "left");
    const onLeft = show.some((r) => sideOf(r) === "left"), onRight = show.some((r) => sideOf(r) === "right");
    const up = show.some((r) => r.at[1] < home.at[1] - 0.0003);
    const view = { padding: wide ? { top: up ? 130 : 112, bottom: up ? 60 : 110, left: onLeft ? 540 : 440, right: 190 }
      : { top: up ? 150 : 92, bottom: up ? 50 : 92, left: onLeft ? 150 : 84, right: onRight ? 156 : 84 }, maxZoom: 16 };
    const zoom = m.cameraForBounds(b, view)?.zoom ?? 12;
    if (deep) m.setPadding({ top: 0, bottom: 0, left: wide ? 340 : 0, right: 0 }); // the panel lies over the left side
    const px = (d) => (d * 1000 * 512 * 2 ** zoom) / (40075016 * Math.cos((home.at[1] * Math.PI) / 180)); // km → pixels
    for (const r of show) {
      const long = px(km(home.at, r.at)) > 150; // room for the kilometres on the line itself
      const time = r.walk && r.walk <= 20 ? `${minText(r.walk)} walk` : `${minText(r.drive)} drive`;
      const el = pill(r.short, long ? time : `${kmText(r.km)} · ${time}`, sideOf(r));
      marks.current.push(new L.Marker({ element: el }).setLngLat(r.at).addTo(m));
      if (long) marks.current.push(new L.Marker({ element: badge(kmText(r.km)) }).setLngLat(middle(r.line)).addTo(m));
    }
    m.getSource("way")?.setData({ type: "FeatureCollection", features: show.map((r) => ({ type: "Feature", properties: { road: r.road }, geometry: { type: "LineString", coordinates: r.line } })) });
    // last, so the property lies on top of everything
    marks.current.push(new L.Marker({ element: homePin(property, home.exact, up || deep, deep && home.exact), opacityWhenCovered: "0.9" }).setLngLat(home.at).addTo(m));
    if (!deep) m.fitBounds(b, { ...view, duration: 900 });
    else if (chosen) { setSpin(false); m.fitBounds(b, { padding: { top: 150, bottom: 80, left: 90, right: 120 }, maxZoom: 16.5, pitch: 50, bearing: 0, duration: 2200 }); }
    else m.flyTo({ center: home.at, zoom: home.exact ? 16.7 : 14.8, pitch: 55, bearing: -30, duration: 2600 });
    if (deep && !chosen && turnNext.current) m.once("moveend", (e) => { if (!e.originalEvent) setSpin(true); });
    turnNext.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, deep, home, rows, chosen, move, property?.id, property?.title]);

  // 5) map / photo / 3D
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return undefined;
    let off = false;
    showPhoto(m, kind !== "map");
    if (kind !== "3d") return undefined;
    const compass = new window.maplibregl.NavigationControl({ showZoom: false, visualizePitch: true });
    setErr("");
    open3d(m).then(() => { if (off) return; m.addControl(compass, "bottom-right"); setDeep(true); }, () => { if (!off) { setErr("The 3D view is not available right now."); setKind("photo"); } });
    return () => { off = true; setDeep(false); setSpin(false); setGold(false); if (map.current !== m) return; if (m.hasControl(compass)) m.removeControl(compass); close3d(m); };
  }, [kind, ready]);

  // the property's own building in gold, then one slow round of the camera
  const own = home?.exact && !home.street ? home.at : null;
  useEffect(() => {
    const m = map.current;
    if (!deep || !m) return undefined;
    let went = false;
    const paint = () => setGold(markHouse(m, own)), go = () => { if (went) return; went = true; paint(); if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setSpin(true); };
    let mine = false; // setPitch ends with a moveend of its own
    const safe = () => { if (mine) return; mine = true; keepAbove(m); mine = false; };
    m.once("idle", go); const late = setTimeout(go, 12000); m.on("zoomend", paint); m.on("moveend", safe);
    return () => { clearTimeout(late); m.off("idle", go); m.off("zoomend", paint); m.off("moveend", safe); };
  }, [deep, own]);
  useEffect(() => {
    const m = map.current, el = box.current;
    if (!spin || !m || !el) return undefined;
    let id = 0, last = performance.now(), done = 0;
    const step = (t) => {
      const turn = Math.min(t - last, 60) * 0.005; last = t; // 5 degrees a second
      const r = el.getBoundingClientRect();
      if (r.bottom > 0 && r.top < window.innerHeight) { m.setBearing(m.getBearing() + turn); done += turn; }
      if (done >= 360) setSpin(false); else id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    const stop = () => setSpin(false), on = ["pointerdown", "wheel", "touchstart"];
    on.forEach((e) => el.addEventListener(e, stop, { passive: true }));
    return () => { cancelAnimationFrame(id); on.forEach((e) => el.removeEventListener(e, stop)); };
  }, [spin]);
  const circle = () => { if (spin) return setSpin(false); if (!pick) return setSpin(true); turnNext.current = true; return setPick(null); };

  // 6) admin puts the pin on the house: drag it or tap the map
  const moving = !!move;
  useEffect(() => {
    const m = map.current, L = window.maplibregl;
    if (!ready || !m || !moving) return undefined;
    marks.current.forEach((x) => x.remove());
    marks.current = [];
    m.getSource("way")?.setData({ type: "FeatureCollection", features: [] });
    const el = document.createElement("div");
    el.className = "rb-home moving";
    el.innerHTML = `<span>${HOUSE}</span>`;
    const pin = new L.Marker({ element: el, draggable: true }).setLngLat(home.at).addTo(m);
    pinRef.current = pin;
    const keep = () => { const p = pin.getLngLat(); setMove([p.lng, p.lat]); };
    const tap = (e) => { pin.setLngLat(e.lngLat); keep(); };
    pin.on("dragend", keep);
    m.on("click", tap);
    m.easeTo({ center: home.at, zoom: 16.2 });
    return () => { m.off("click", tap); pin.remove(); pinRef.current = null; };
  }, [ready, moving, home?.at]);

  const savePin = async () => {
    setSaving(true);
    setErr("");
    try {
      const { error } = await supabase.from("property_geo").upsert({ property_id: property.id, lat: move[1], lng: move[0], status: "ok", query: BY_HAND });
      if (error) throw error;
      forgetPoints();
      setHome({ at: move, exact: true });
      setMove(null);
    } catch {
      setErr("The point could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const find = async (e) => {
    e.preventDefault();
    const text = q.trim();
    if (!text || busy) return;
    setBusy(true);
    setErr("");
    try {
      const hit = await geocode(/davos|klosters|switzerland|schweiz/i.test(text) ? text : `${text}, Davos`);
      if (!hit) { setErr("This place was not found near Davos. Try another name or street."); setTyped(null); setPick(null); }
      else { setTyped({ id: "typed", name: text, short: text.length > 24 ? `${text.slice(0, 23)}…` : text, at: [hit.lng, hit.lat] }); setPick("typed"); }
    } catch {
      setErr("The place search is not available right now.");
    } finally {
      setBusy(false);
    }
  };

  const route = chosen && `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(mapQuery)}&destination=${chosen.at[1]},${chosen.at[0]}&travelmode=${chosen.walk && chosen.walk <= 20 ? "walking" : "driving"}`;

  return (
    <div className={`rb-map ${compact ? "compact" : "mt-[18px]"}`}>
      <div className="rb-map-stage">
        {broken ? (
          <iframe title={`Map of ${mapQuery}`} className="absolute inset-0 h-full w-full border-0" loading="lazy" referrerPolicy="no-referrer"
            src={`https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=14&output=embed`} />
        ) : (
          <div ref={box} className="rb-map-box" role="region" aria-label={`Map of ${property.title}`} />
        )}
        {!ready && !broken && <div className="absolute inset-0 grid place-items-center text-charcoal/50"><Loader2 className="h-6 w-6 animate-spin" aria-label="Loading map" /></div>}
        {ready && (
          <div className="rb-map-kind" role="group" aria-label="Map type">
            {[["map", "Map"], ["photo", "Satellite"], ["3d", "3D"]].map(([k, t]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{t}</button>)}
          </div>
        )}
        {ready && kind === "3d" && (
          <button type="button" className="rb-map-fly" disabled={!deep} onClick={circle} aria-pressed={spin}>
            {!deep ? <><Loader2 className="animate-spin" />Loading 3D</> : spin ? <><Pause />Stop</> : <><Play />Fly around</>}
          </button>
        )}
      </div>

      {!compact && <div className="rb-map-panel">
        {move ? (
          <div className="p-4">
            <b className="block text-[17px]">Set the exact point</b>
            <p className="mt-1 text-sm text-[#4b4740]">Drag the pin to the house, or click the house on the map. Satellite view helps.</p>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={savePin} disabled={saving} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-charcoal px-4 text-sm font-semibold text-white disabled:opacity-50">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save point
              </button>
              <button type="button" onClick={() => { setMove(null); setErr(""); }} className="h-11 rounded-full border border-[#b5ad9d] bg-white px-4 text-sm font-semibold">Cancel</button>
            </div>
            {err && <p className="mt-3 text-sm font-semibold text-[#b42318]" role="alert">{err}</p>}
          </div>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-3 px-4 pt-4">
              <b className="text-[17px]">How far is it?</b>
              {chosen && ready && <button type="button" onClick={() => { setPick(null); setErr(""); }} className="text-[13.5px] font-semibold text-[#765920] hover:underline">Davos and Klosters</button>}
            </div>
            {home?.street && <p className="px-4 pt-1 text-[13px] leading-snug text-[#625d54]">The pin shows the street, not the exact house.</p>}
            {home && !home.exact && <p className="px-4 pt-1 text-[13px] leading-snug text-[#625d54]">The exact point is not on the map yet. The circle is the middle of {property.location || "the town"}, so distances can differ a little.</p>}
            <ul className="mt-2">
              {rows.map((r) => (
                <li key={r.id}>
                  <button type="button" className="rb-map-row" aria-pressed={pick === r.id || (!chosen && FIRST.includes(r.id))} onClick={() => { setErr(""); setPick(r.id); }}>
                    <span className="min-w-0 flex-1 truncate text-left">{r.name}</span>
                    <span className="rb-map-num">
                      <b>{kmText(r.km)}</b>
                      <small>
                        {r.walk && r.walk <= 60 && <span><WalkIcon aria-label="Walking" />{minText(r.walk)}</span>}
                        <span><CarIcon aria-label="By car" />{minText(r.drive)}</span>
                      </small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <form onSubmit={find} className="mx-3 mb-3 mt-2 flex items-center gap-2 rounded-full border border-[#d9d2c3] bg-white py-1 pl-3.5 pr-1">
              <input value={q} onChange={(e) => setQ(e.target.value.slice(0, 120))} placeholder="Hotel, restaurant or street"
                className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[14.5px] outline-none focus:ring-0" aria-label="Distance to another place" />
              {(q || typed) && <button type="button" onClick={() => { setQ(""); setTyped(null); setErr(""); if (pick === "typed") setPick(null); }} aria-label="Clear" className="grid h-8 w-8 flex-none place-items-center rounded-full text-charcoal/50 hover:bg-[#efeadf]"><X className="h-4 w-4" /></button>}
              <button type="submit" disabled={busy || !q.trim()} aria-label="Show distance" className="grid h-9 w-9 flex-none place-items-center rounded-full bg-charcoal text-white disabled:opacity-40">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              </button>
            </form>
            {err && <p className="px-4 pb-3 text-sm font-semibold text-[#b42318]" role="alert">{err}</p>}
            {isAdmin && ready && home && (home.street || !home.exact) && (
              <button type="button" onClick={() => { setErr(""); setPick(null); if (kind === "3d") setKind("photo"); setMove(home.at); }} className="mx-3 mb-3 flex h-11 w-[calc(100%-24px)] items-center justify-center gap-2 rounded-full bg-[#b8924a] text-sm font-bold text-charcoal hover:bg-[#a9843f]">
                <Crosshair className="h-4 w-4" />Set the exact point
              </button>
            )}
            {(chosen || (isAdmin && ready && home?.exact && !home.street)) && (
              <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-[#e6dfd1] px-4 py-3 text-[13.5px] font-semibold text-[#765920]">
                {chosen && <a href={route} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:underline"><Navigation className="h-4 w-4" />Route in Google Maps</a>}
                {isAdmin && ready && home?.exact && !home.street && (
                  <button type="button" onClick={() => { setErr(""); setPick(null); if (kind === "3d") setKind("photo"); setMove(home.at); }} className="inline-flex items-center gap-1.5 hover:underline">
                    <MapPin className="h-4 w-4" />Move the pin
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>}
      <p className={`mt-2 text-xs text-[#6f6a5f] ${compact ? "" : "md:absolute md:left-1 md:top-full md:mt-2"}`}>{deep && <span>{gold ? "The gold building is this property. " : ""}To turn the view, hold the right mouse button or use two fingers. </span>}Distances and times are approximate. Map © swisstopo, roads © OpenStreetMap contributors.</p>
    </div>
  );
}
