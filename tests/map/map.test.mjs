import fs from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { PLACES, ROAD, trip, way, townPoint, parseKm, kmText, minText, km } from "../../src/utils/mapRoute.js";
import { close3d, holdLevel, houseAt, keepAbove, open3d, recolour, showPhoto } from "../../src/utils/mapEngine.js";

const at = (id) => PLACES.find((p) => p.id === id);

test("Davos to Klosters follows the road, not the straight line", () => {
  const t = trip(at("congress").at, at("klosters"));
  assert.ok(t.km > 11.5 && t.km < 13.5, `${t.km}`); // road planner: 12.4 km, 16 min
  assert.ok(t.drive >= 15 && t.drive <= 19, `${t.drive}`);
  assert.equal(t.walk, null);
  assert.equal(t.road, true);
  assert.deepEqual(t.line[0], at("congress").at);
  assert.deepEqual(t.line.at(-1), at("klosters").at);
});
test("both directions give the same distance", () => {
  const a = at("platz").at, b = at("klosters").at;
  assert.ok(Math.abs(way(a, b).km - way(b, a).km) < 0.001);
});
test("near places: soft arc, walking time; a saved distance wins", () => {
  const t = trip([9.8245, 46.7958], at("congress"));
  assert.equal(t.road, false);
  assert.ok(t.km > 0.6 && t.km < 1.3);
  const s = trip([9.8245, 46.7958], at("congress"), 0.3);
  assert.equal(s.km, 0.3);
  assert.equal(s.walk, 4);
});
test("other towns: Wiesen, Alvaneu, Klosters Dorf", () => {
  const w = trip(townPoint("Davos Wiesen"), at("congress"));
  assert.ok(w.km > 16.5 && w.km < 18.5, `${w.km}`); // road planner: 17.5 km
  assert.ok(trip(townPoint("Alvaneu"), at("klosters")).km > 33);
  assert.notDeepEqual(townPoint("Klosters Dorf"), townPoint("Klosters"));
  assert.deepEqual(townPoint("", "Casa Mele, Davos"), [9.83, 46.7985]);
  assert.deepEqual(townPoint(null, undefined), [9.83, 46.7985]);
  assert.ok(ROAD.every((p, i) => !i || km(ROAD[i - 1], p) < 1));
});
test("texts", () => {
  assert.equal(parseKm("300 m"), 0.3);
  assert.equal(parseKm("3,5 km"), 3.5);
  assert.equal(parseKm(""), null);
  assert.equal(parseKm("nearby"), null);
  assert.equal(kmText(0.31), "300 m");
  assert.equal(kmText(0.97), "1.0 km");
  assert.equal(minText(60), "1 h");
  assert.equal(minText(75), "1 h 15 min");
});
test("the photo lies under the names; names are readable on it and go back", () => {
  const s = recolour({ version: 8, sources: {}, layers: [
    { id: "background", type: "background", paint: { "background-color": "#000" } }, { id: "road_number", type: "symbol" },
    { id: "place_city", type: "symbol", paint: { "text-color": "#000", "text-halo-width": 1 } }] });
  assert.deepEqual(s.layers.map((l) => l.id), ["background", "photo", "place_city"]);
  assert.equal(s.layers[0].paint["background-color"], "#fdfbf6");
  const set = {};
  const map = { getStyle: () => s, setLayoutProperty() {}, setPaintProperty: (id, k, v) => { set[`${id} ${k}`] = v; } };
  showPhoto(map, true);
  assert.equal(set["place_city text-color"], "#ffffff");
  showPhoto(map, false);
  assert.equal(set["place_city text-color"], "#1a1a1a");
  assert.equal(set["place_city text-halo-width"], 1);
});

/* ---------- finding the house ---------- */
import { streetOf, townOnly, lookup, locate, wrongPoint, isChecked } from "../../src/utils/locate.js";
const answer = (register, osm) => { const asked = []; globalThis.fetch = async (u) => {
  const q = new URL(u); asked.push(q);
  const reg = q.host === "api3.geo.admin.ch";
  return { ok: true, json: async () => (reg ? { results: register(q.searchParams.get("searchText")).map(([label, lat, lon]) => ({ attrs: { label, lat, lon } })) } : osm || []) };
}; return asked; };

test("streets and town names are told apart", () => {
  assert.deepEqual(streetOf("Talstr. 15 A, Davos"), { street: "Talstrasse", no: "15a" });
  assert.deepEqual(streetOf("Scalettastrasse Studio, Davos Platz"), { street: "Scalettastrasse", no: "" });
  assert.equal(streetOf("7270 Davos Platz"), null);
  assert.ok(townOnly("Davos, Switzerland") && townOnly("7270 Davos Platz") && townOnly(""));
  assert.ok(!townOnly("Casa Mele, Davos"));
});
test("the town alone is never looked up and is not a point", async () => {
  const asked = answer(() => [], [{ lat: "46.79", lon: "9.82", class: "amenity", type: "post_box" }]);
  assert.equal(await lookup("Davos, Switzerland"), null);
  assert.equal(asked.length, 0);
  assert.ok(wrongPoint([9.8236892, 46.796198], "Davos, Switzerland"));
  assert.ok(!wrongPoint([9.8236892, 46.796198], "Promenade 63, Davos"));
  assert.ok(!wrongPoint([9.8291, 46.8019], "Davos, Switzerland"));
});
test("exact house; other streets, other towns and other numbers are refused", async () => {
  answer(() => [["Hohe Promenade 63 <b>7260 Davos Dorf</b>", 46.8057, 9.8332], ["Promenade 63 <b>7270 Davos Platz</b>", 46.79652, 9.82156], ["Promenade 63 <b>7000 Chur</b>", 46.85, 9.53]]);
  assert.deepEqual(await lookup("Promenade 63, 7270 Davos Platz"), { at: [9.82156, 46.79652], level: "house" });
  assert.equal((await lookup("Promenade 64, Davos")).level, "street");
});
test("a property whose address is only the town is found by the street in its name", async () => {
  answer(() => [["Scalettastrasse 1a <b>7270 Davos Platz</b>", 46.80147, 9.82858], ["Scalettastrasse 1 <b>7270 Davos Platz</b>", 46.80181, 9.82894]]);
  const h = await locate("Davos, Switzerland", "Scalettastrasse Studio, Davos Platz", "Davos");
  assert.equal(h.level, "street");
  assert.ok(Math.abs(h.at[0] - 9.8287) < 0.001);
  const asked = answer(() => [], [{ lat: "46.8", lon: "9.83", class: "tourism", type: "hotel" }]);
  assert.equal(await locate("Davos", "Modern apartment with view", "Davos"), null);
  assert.equal(asked.length, 0);
  assert.equal((await locate("Davos", "Casa Mele", "Davos")).level, "house");
});
test("points set by hand or checked are left alone", () => {
  assert.ok(isChecked("set by hand") && isChecked("swiss: x") && isChecked("street: x") && isChecked("none: x"));
  assert.ok(!isChecked("Promenade 63, Davos, Switzerland") && !isChecked(null));
});
test("the map keeps its height when the style sheet of MapLibre loads after ours", () => {
  const css = fs.readFileSync("src/styles/v35.css", "utf8"); // .maplibregl-map sets position: relative, so one class is not enough
  assert.match(css, /\.rb-map \.rb-map-box\{position:absolute;inset:0/); assert.ok(!/^\.rb-map-box\{/m.test(css));
});

/* ---------- 3D view ---------- */
const box = (x, y, d = 1) => [[x, y], [x + d, y], [x + d, y + d], [x, y + d], [x, y]];
test("3D: only the building on the point is marked, not its neighbours in the same feature, and not a courtyard", () => {
  const f = [{ properties: { render_height: 12 }, geometry: { type: "MultiPolygon", coordinates: [[box(0, 0)], [box(5, 5)]] } }, { properties: {}, geometry: { type: "Polygon", coordinates: [box(10, 10, 4), box(11, 11)] } }];
  const h = houseAt(f, [5.5, 5.5]); assert.deepEqual(h.geometry.coordinates, [box(5, 5)]); assert.equal(h.properties.render_height, 12);
  assert.equal(houseAt(f, [3, 3]), null); assert.equal(houseAt(f, [11.5, 11.5]), null); assert.equal(houseAt(f, [10.5, 10.5]).properties.render_height, 7); assert.equal(houseAt([], [0, 0]), null);
});
const fake3d = () => {
  const m = { log: [], pitch: 60, src: {}, terrain: null, on: {}, transform: { elevation: 1500, getCameraLngLat: () => 0, getCameraAltitude: () => 2000 - m.pitch * 5 } }, sw = (n) => ({ enable: () => m.log.push(`${n} on`), disable: () => m.log.push(`${n} off`), enableRotation: () => m.log.push(`${n} on`), disableRotation: () => m.log.push(`${n} off`) });
  return Object.assign(m, { dragRotate: sw("drag"), touchZoomRotate: sw("turn"), touchPitch: sw("tilt"), getSource: (k) => m.src[k], addSource: (k, v) => { m.src[k] = v; }, addLayer: (l, before) => m.log.push(`${l.id} < ${before}`), getStyle: () => ({ layers: [{ id: "base", type: "fill" }, { id: "names", type: "symbol" }] }), setLayoutProperty: (id, _, v) => m.log.push(`${id} ${v}`),
    setMaxPitch() {}, setTerrain: (t) => { m.t = t; }, getTerrain: () => m.t, setSky() {}, on: (e, f) => { m.h = f; }, off: () => { m.h = null; }, once: (e, f) => { m.o = f; }, setCenterClampedToGround: (v) => m.log.push(`clamp ${v}`), setCenterElevation: (v) => m.log.push(`level ${v}`), setPadding() {}, getBearing: () => 0, setBearing: (v) => m.log.push(`turn ${v}`), jumpTo: (v) => m.log.push(`jump ${v.pitch}`), getPitch: () => m.pitch, setPitch: (v) => { m.pitch = v; } });
};
test("3D opens over the photo and under the names, closes again, and stays shut without heights", async () => {
  const old = globalThis.fetch, m = fake3d();
  try {
    globalThis.fetch = async () => ({ ok: false }); await assert.rejects(open3d(m)); assert.ok(!m.t && !m.src.heights);
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ tiles: ["t"], encoding: "terrarium", tileSize: 512 }) }); await open3d(m);
    assert.ok(m.log.includes("houses-3d < names") && m.log.includes("mine-3d < names") && m.log.includes("drag on")); assert.equal(m.t.source, "heights");
    close3d(m); assert.equal(m.t, null); assert.equal(m.h, null); assert.ok(m.log.includes("houses-3d none") && m.log.includes("drag off") && m.log.includes("jump 0"));
    await open3d(m); assert.equal(m.log.filter((x) => x === "houses-3d < names").length, 1); // the layers are only made once
  } finally { globalThis.fetch = old; }
});
test("3D: the camera never stays under the ground", () => {
  const m = fake3d(); m.t = {}; const watch = holdLevel(m); watch(); assert.deepEqual(m.log, []);
  m.transform.elevation = 0; watch(); watch(); assert.deepEqual(m.log, ["clamp false", "level 1500"]); m.o(); assert.deepEqual(m.log.slice(-2), ["clamp true", "turn 0.02"]);
  for (let i = 0; i < 20; i++) { watch(); m.o(); } assert.equal(m.log.filter((x) => x === "level 1500").length, 8); // no endless loop
  m.terrain = { getElevationForLngLat: () => 1750 }; assert.equal(keepAbove(m), true); assert.equal(m.pitch, 42); assert.equal(keepAbove(m), false);
  m.terrain = null; m.pitch = 60; keepAbove(m); assert.equal(m.pitch, 60);
});
