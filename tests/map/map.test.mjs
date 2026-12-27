import test from "node:test";
import assert from "node:assert/strict";
import { PLACES, ROAD, trip, way, townPoint, parseKm, kmText, minText, km } from "../../src/utils/mapRoute.js";
import { recolour, showPhoto } from "../../src/utils/mapEngine.js";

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
