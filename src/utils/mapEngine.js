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
