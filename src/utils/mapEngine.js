/*
 * The map of the property page: MapLibre (free) with the official Swiss map of swisstopo
 * (free, no key, source must be named: "© swisstopo" stays visible on the map).
 * Loaded from the CDN the first time a map is shown, one fixed version with integrity hashes.
 */
const V = "https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl";
const JS_SRI = "sha384-X6kbdejl82fAIaiA17OIV7LfhWyT6rQvwuUjE6h1+vcrMM+DMjVkzy6lgHDrNksF";
const CSS_SRI = "sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK";
const STYLE = "https://vectortiles.geo.admin.ch/styles/ch.swisstopo.lightbasemap.vt/style.json";
const PHOTO = "https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg";

let lib = null;
export function loadMapLibre() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (lib) return lib;
  const add = (tag, props) => new Promise((ok, no) => {
    const el = document.createElement(tag);
    Object.assign(el, props, { crossOrigin: "", onload: ok, onerror: () => no(new Error("The map could not load")) });
    document.head.appendChild(el);
  });
  lib = Promise.all([
    add("link", { rel: "stylesheet", href: `${V}.css`, integrity: CSS_SRI }),
    add("script", { src: `${V}.js`, integrity: JS_SRI, async: true }),
  ]).then(() => window.maplibregl, (e) => { lib = null; throw e; });
  return lib;
}

/* The site's own colours on the Swiss map: warm paper, sand buildings, no red railway, less small print. */
const HIDE = /^(contour_line_pt|spot_elevation|hazard|hachure|boundary|boundary_disputed|construct|construct_line|scree_.*|road_number)$/;
const PAINT = {
  background: ["background-color", "#fdfbf6"],
  building: ["fill-color", "#dccfb8"],
  building_casing: ["line-color", "#cbbb9e"],
  hillshade_yellow: ["fill-color", "#e9c46a"],
  contour_line: ["line-color", "#e2d8c4"],
  public_transport: ["line-color", "#a08a74"],
  l1_public_transport: ["line-color", "#a08a74"],
  tunnel_public_transport: ["line-color", "#c4b5a2"],
  l2_public_transport_aerialway: ["line-color", "#a08a74"],
  transportation_label: ["text-color", "#6b6356"],
  poi_rank1: ["text-color", "#6b5a3a"],
  poi_rank2: ["text-color", "#7d7466"],
  place_town_village: ["text-color", "#1a1a1a"],
  place_city: ["text-color", "#1a1a1a"],
};
export function recolour(style) {
  const s = { ...style, layers: style.layers.filter((l) => !HIDE.test(l.id)).map((l) => {
    const p = PAINT[l.id];
    return p ? { ...l, paint: { ...l.paint, [p[0]]: p[1] } } : l;
  }) };
  s.sources = { ...s.sources, photo: { type: "raster", tiles: [PHOTO], tileSize: 256, maxzoom: 19, attribution: "© swisstopo" } };
  // the aerial photo lies under all names, so streets and places stay readable
  const names = s.layers.findIndex((l) => l.type === "symbol");
  s.layers.splice(names < 0 ? s.layers.length : names, 0, { id: "photo", type: "raster", source: "photo", layout: { visibility: "none" } });
  return s;
}
let styleOnce = null;
export function mapStyle() {
  if (!styleOnce) styleOnce = fetch(STYLE).then((r) => { if (!r.ok) throw new Error("The map could not load"); return r.json(); }).then(recolour).catch((e) => { styleOnce = null; throw e; });
  return styleOnce;
}

/** Map or aerial photo. On the photo all names turn white with a dark edge, so they can be read. */
const KEEP = ["text-color", "text-halo-color", "text-halo-width"];
const ON_PHOTO = ["#ffffff", "rgba(20,18,14,0.85)", 1.6];
export function showPhoto(map, on) {
  map.setLayoutProperty("photo", "visibility", on ? "visible" : "none");
  const names = map.getStyle().layers.filter((l) => l.type === "symbol");
  map.__names = map.__names || Object.fromEntries(names.map((l) => [l.id, KEEP.map((k) => l.paint?.[k])]));
  for (const l of names) KEEP.forEach((k, i) => map.setPaintProperty(l.id, k, on ? ON_PHOTO[i] : map.__names[l.id][i]));
}

/*
 * 3D view: the aerial photo of swisstopo laid over the real mountains, with the buildings on top.
 * Heights: Mapterhorn (open data, for Switzerland swissALTI3D). Buildings: OpenFreeMap (OpenStreetMap).
 * Both are free and need no key; their names appear by themselves in the corner of the map.
 */
const HEIGHTS = "https://tiles.mapterhorn.com/tilejson.json";
const HOUSES = "https://tiles.openfreemap.org/planet";
const SKY = { "sky-color": "#6fa8dc", "horizon-color": "#eef3f6", "fog-color": "#eef3f6", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.8 };
const TALL = ["coalesce", ["get", "render_height"], 7];
const block = (id, source, color, height) => ({
  id, type: "fill-extrusion", source,
  paint: { "fill-extrusion-color": color, "fill-extrusion-height": height, "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0], "fill-extrusion-opacity": 0.94 },
});
/** Throws when the heights cannot be loaded, so the page can stay with the flat map. */
export async function open3d(map) {
  if (!map.getSource("heights")) {
    const r = await fetch(HEIGHTS); if (!r.ok) throw new Error("no heights");
    const info = await r.json();
    if (!map.getSource("heights")) {
      map.addSource("heights", { type: "raster-dem", tiles: info.tiles, tileSize: info.tileSize || 512, encoding: info.encoding || "terrarium", maxzoom: info.maxzoom || 14, attribution: info.attribution });
      map.addSource("houses", { type: "vector", url: HOUSES });
      map.addSource("mine", { type: "geojson", data: NONE });
      const names = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
      map.addLayer({ ...block("houses-3d", "houses", ["interpolate", ["linear"], TALL, 0, "#f3ecdf", 25, "#e2d5bd", 60, "#cdbb9b"], TALL), "source-layer": "building", minzoom: 13, filter: ["!=", ["get", "hide_3d"], true] }, names);
      map.addLayer(block("mine-3d", "mine", "#d9a441", ["+", TALL, 0.6]), names);
    }
  }
  for (const id of ["houses-3d", "mine-3d"]) map.setLayoutProperty(id, "visibility", "visible");
  map.setMaxPitch(68);
  map.setTerrain({ source: "heights", exaggeration: 1.1 });
  map.setSky(SKY);
  map.dragRotate.enable(); map.touchZoomRotate.enableRotation(); map.touchPitch.enable();
  map.__level = map.__level || holdLevel(map); map.on("render", map.__level);
}
/**
 * While the heights of a place are still loading MapLibre takes 0 m for the ground. In Davos (1560 m) the camera
 * would then stand under the mountains and see nothing, for good. So the last known height is kept until they are there.
 */
export function holdLevel(map, start = 1560) {
  let good = start, held = false, tries = 0; // no heights at all (service down): give up and show the photo flat
  return () => {
    const now = map.transform.elevation;
    if (now > 100) { if (!held) { good = now; tries = 0; } return; }
    if (held || tries >= 8 || !map.getTerrain()) return;
    held = true; tries++;
    map.setCenterClampedToGround(false); map.setCenterElevation(good);
    map.once("idle", () => { held = false; if (map.getTerrain()) { map.setCenterClampedToGround(true); map.setBearing(map.getBearing() + 0.02); } }); // the ground is only drawn again after a small move
  };
}
export function close3d(map) {
  if (!map.getSource("heights")) return;
  map.off("render", map.__level); map.setCenterClampedToGround(true);
  map.setTerrain(null);
  for (const id of ["houses-3d", "mine-3d"]) map.setLayoutProperty(id, "visibility", "none");
  map.dragRotate.disable(); map.touchZoomRotate.disableRotation(); map.touchPitch.disable();
  map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
  map.jumpTo({ pitch: 0, bearing: 0 }); map.setMaxPitch(60);
}
const NONE = { type: "FeatureCollection", features: [] };
const inside = ([x, y], ring) => {
  let yes = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j];
    if ((b > y) !== (d > y) && x < ((c - a) * (y - b)) / (d - b) + a) yes = !yes;
  }
  return yes;
};
/** The one building that stands on this point, or null. Several buildings can share one feature, so only its own outline is taken. */
export function houseAt(features, at) {
  for (const f of features) {
    const shapes = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [];
    const own = shapes.find((s) => inside(at, s[0]) && !s.slice(1).some((hole) => inside(at, hole)));
    if (own) return { type: "Feature", properties: { render_height: f.properties?.render_height ?? 7, render_min_height: f.properties?.render_min_height ?? 0 }, geometry: { type: "Polygon", coordinates: own } };
  }
  return null;
}
/** Paints the property's own building gold. True when one was found. */
export function markHouse(map, at) {
  const house = at ? houseAt(map.querySourceFeatures("houses", { sourceLayer: "building" }), at) : null;
  map.getSource("mine")?.setData(house ? { type: "FeatureCollection", features: [house] } : NONE);
  return !!house;
}
/** Metres between the camera and the ground below it; null when it cannot be told. */
export function roomBelow(map) {
  try {
    const t = map.transform, ground = map.terrain?.getElevationForLngLat(t.getCameraLngLat(), t);
    return Number.isFinite(ground) ? t.getCameraAltitude() - ground : null;
  } catch { return null; }
}
/** In a narrow valley a flat view can put the camera inside a mountain: then it looks down more steeply. */
export function keepAbove(map, least = 40) {
  const from = map.getPitch();
  while (map.getPitch() > 5 && (roomBelow(map) ?? least) < least) map.setPitch(Math.max(5, map.getPitch() - 6));
  return map.getPitch() !== from;
}
