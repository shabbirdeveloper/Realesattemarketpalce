/*
 * Distances and road lines for the property map. No React, no network: a property's
 * position is never sent to a routing service.
 * ROAD is the main road Alvaneu – Wiesen – Davos Platz – Davos Dorf – Klosters, taken
 * once from OpenStreetMap (© OpenStreetMap contributors, ODbL) and simplified to about 7 m.
 * Points in this file are [lng, lat], like the map library uses them.
 */
const CODED =
  "964672,4667891 48,-20 192,40 116,68 191,52 165,15 183,84 180,22 217,-18 104,27 279,146 105,43 125,27 49,37 96,38 27,35 -9,72 62,95 141,67 46,36 92,15 " +
  "57,86 35,-4 36,-41 55,-17 179,13 120,-11 160,38 125,12 308,-27 135,17 256,77 241,104 105,66 85,9 46,39 58,27 57,50 67,16 84,40 36,6 90,-16 113,53 " +
  "107,8 102,50 18,22 -12,94 15,102 -31,147 29,51 45,2 44,-38 67,-22 109,-105 44,-16 39,6 81,35 99,71 274,154 50,47 480,263 124,103 248,97 43,37 13,40 " +
  "18,13 61,6 25,-91 -20,-94 -107,-70 -174,-20 -25,-27 20,-88 71,-32 57,-49 38,-54 48,-21 125,-12 38,6 84,60 62,65 41,2 130,-36 51,23 47,37 77,4 43,34 " +
  "67,16 14,23 -87,95 -13,29 7,58 40,21 48,-10 76,-87 60,-38 303,-64 115,1 770,84 478,95 413,140 694,391 433,281 105,79 109,202 127,183 65,70 87,66 " +
  "415,225 67,60 161,187 92,128 84,201 177,161 32,162 208,204 67,84 35,62 38,150 95,99 58,100 8,108 -47,124 11,60 124,117 57,175 137,116 38,234 97,227 " +
  "31,123 250,227 73,163 129,115 19,102 69,105 -17,81 17,46 152,90 161,30 97,3 226,63 44,29 82,89 58,133 126,78 136,193 13,61 -34,86 30,63 52,36 193,92 " +
  "51,55 6,165 -36,166 31,98 74,68 138,70 61,46 130,187 224,183 92,109 101,171 214,272 59,34 119,40 28,23 18,57 -53,159 17,39 126,108 97,113 191,117 95,1 " +
  "68,-34 23,5 51,66 171,146 198,110 85,146 102,105 368,260 475,176 230,66 102,64 81,87 33,65 70,346 34,62 152,125 -12,47 120,93 21,-1 58,51 -4,10 " +
  "284,219 61,118 78,69 -5,48 -102,109 -12,58 15,46 42,45 274,135 69,53 46,80 21,119 84,154 191,120 498,519 6,54 -34,49 -173,113 -151,41 -29,32 -6,37 " +
  "20,58 38,50 163,137 37,126 225,450 34,22 51,10 250,-57 135,0 190,29 732,-133 70,0 199,63 172,71 32,29 78,127 116,90 73,81 110,53 47,42 70,156 92,127 " +
  "-6,27 -64,58 -11,25 47,80 27,134 -23,29 -85,25 -98,62 -162,-1 -38,25 -73,198 22,28 93,50 20,29 -19,262 -21,74 -102,109 7,20 24,14 58,-7 90,-80 70,-41 " +
  "-4,-38 -35,8 -98,100 9,43 -59,134 90,223 14,142 -23,130 12,6 19,-6 40,-53 36,-204 54,-75 27,-8 36,37 46,150 -1,37 -24,43 5,40 153,138 12,26 1,10 " +
  "-77,18 -93,53 -79,109";
export const ROAD = (() => {
  let x = 0, y = 0;
  return CODED.trim().split(/\s+/).map((s) => {
    const [a, b] = s.split(",").map(Number);
    x += a; y += b;
    return [x / 1e5, y / 1e5];
  });
})();

/* Fixed places. The first two are the ones shown when the map opens. */
export const PLACES = [
  { id: "congress", name: "Davos Congress Centre", short: "Davos Congress", at: [9.8316, 46.8006], word: "congress" },
  { id: "klosters", name: "Klosters", short: "Klosters", at: [9.8809, 46.8694] },
  { id: "promenade", name: "Promenade", short: "Promenade", at: [9.8214, 46.7964], word: "promenade" },
  { id: "platz", name: "Davos Platz station", short: "Davos Platz", at: [9.821, 46.7918] },
  { id: "dorf", name: "Davos Dorf station", short: "Davos Dorf", at: [9.8415, 46.8096] },
];

/* Middle of each town (swisstopo), used only when a property has no point of its own. */
const TOWNS = [
  [/klosters[\s-]*dorf/i, [9.8732, 46.8842]],
  [/klosters/i, [9.8846, 46.8691]],
  [/alvaneu/i, [9.645, 46.6791]],
  [/wiesen/i, [9.713, 46.7035]],
  [/glaris/i, [9.7764, 46.7412]],
  [/frauenkirch/i, [9.797, 46.7662]],
  [/wolfgang/i, [9.856, 46.8292]],
  [/laret/i, [9.8684, 46.8422]],
  [/davos[\s-]*dorf/i, [9.8408, 46.8082]],
  [/davos[\s-]*platz/i, [9.8208, 46.7929]],
  [/davos/i, [9.83, 46.7985]],
];
export function townPoint(...texts) {
  for (const t of texts) for (const [re, at] of TOWNS) if (re.test(t || "")) return at;
  return [9.83, 46.7985];
}

/** Straight-line km. */
export function km(a, b) {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b[1] - a[1]) / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Closest spot on the main road: { i: segment, at, off: km away }. */
function onRoad(p) {
  const kx = Math.cos((p[1] * Math.PI) / 180);
  let best = null;
  for (let i = 0; i < ROAD.length - 1; i++) {
    const a = ROAD[i], b = ROAD[i + 1];
    const X = (b[0] - a[0]) * kx, Y = b[1] - a[1], x = (p[0] - a[0]) * kx, y = p[1] - a[1];
    const t = Math.max(0, Math.min(1, (x * X + y * Y) / (X * X + Y * Y || 1)));
    const at = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    const off = km(p, at);
    if (!best || off < best.off) best = { i, at, off };
  }
  return best;
}
const length = (line) => line.slice(1).reduce((s, p, i) => s + km(line[i], p), 0);

/** A soft arc for short ways inside the town. */
function arc(a, b) {
  const mx = (a[0] + b[0]) / 2 - (b[1] - a[1]) * 0.22, my = (a[1] + b[1]) / 2 + (b[0] - a[0]) * 0.1;
  return Array.from({ length: 25 }, (_, n) => {
    const t = n / 24, u = 1 - t;
    return [u * u * a[0] + 2 * u * t * mx + t * t * b[0], u * u * a[1] + 2 * u * t * my + t * t * b[1]];
  });
}

/** Way between two points: along the main road when it is far, a soft arc when it is near. */
export function way(a, b) {
  const direct = km(a, b);
  if (direct > 1.2) {
    const p = onRoad(a), q = onRoad(b);
    const part = p.i <= q.i ? ROAD.slice(p.i + 1, q.i + 1) : ROAD.slice(q.i + 1, p.i + 1).reverse();
    const line = [p.at, ...part, q.at];
    const total = length(line) + (p.off + q.off) * 1.3;
    // a place far from the main road (another valley) gets the plain estimate instead
    if (p.off + q.off < direct * 0.6 && total < direct * 2.2) return { km: Math.max(total, direct), line: [a, ...line, b], road: true };
  }
  return { km: direct * 1.3, line: arc(a, b), road: false };
}

/** "1.5 km" / "300 m" → km, else null */
export function parseKm(text) {
  const s = String(text || "").replace(",", ".");
  const n = parseFloat(s);
  if (!(n > 0)) return null;
  return /\d\s*m\b/i.test(s) && !/km/i.test(s) ? n / 1000 : n;
}

/** Same speeds as the rest of the site in town; quicker on the open road after 5 km. */
export const walkMin = (d) => Math.max(1, Math.round(d * 12));
export const driveMin = (d) => Math.max(1, Math.round(d <= 5 ? d * 2 : 10 + (d - 5) * 0.95));

/** Everything the map shows for one place. A distance saved on the property wins over the estimate. */
export function trip(home, place, savedKm) {
  const w = way(home, place.at);
  const d = savedKm || w.km;
  return { ...w, km: d, walk: d <= 5 ? walkMin(d) : null, drive: driveMin(d) };
}
export const kmText = (d) => (d < 0.95 ? `${Math.max(50, Math.round((d * 1000) / 50) * 50)} m` : `${d.toFixed(1)} km`);
export const minText = (n) => (n < 60 ? `${n} min` : `${Math.floor(n / 60)} h ${n % 60 ? `${n % 60} min` : ""}`.trim());
