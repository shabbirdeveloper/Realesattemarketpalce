import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// the words are tested on the source (no JSX runtime in the tests)
const src = readFileSync(new URL("../../src/components/PropertyIcons.jsx", import.meta.url), "utf8");
const words = [...src.matchAll(/^\s+\[(\/.*\/i), (\w+)\],$/gm)].map((m) => [new RegExp(m[1].slice(1, -2), "i"), m[2]]);
const find = (t) => words.find(([re]) => re.test(t))?.[1] || null;

test("each amenity gets the right sign of the client's set", () => {
  const want = { WiFi: "WifiIcon", "Guest toilet": "WcIcon", "Guest bathroom": "GuestBathIcon", "En-suite bathroom": "EnsuiteIcon", "Mountain View": "MountainIcon",
    Sauna: "FireIcon", Fireplace: "FireIcon", "Garage": "ParkingIcon", Elevator: "LiftIcon", "Living room": "SofaIcon", "Master bedroom": "BedIcon", "Bathroom 2": "BathIcon", "Second Floor": "FloorIcon" };
  for (const [t, icon] of Object.entries(want)) assert.equal(find(t), icon, t);
  for (const t of ["Parquet floor", "Bedding", "Balcony", "Heating", "Two terraces"]) assert.equal(find(t), null, t);
});
