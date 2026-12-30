/* Reads a client's WhatsApp or e-mail and ranks the properties that fit (v35 "Client request").
   Everything happens in the browser; the message is not sent or stored anywhere.
   What the property data does not say is listed as "to confirm" instead of being guessed. */
import { chf, congressKm, walkMin, hasLift, hasParking, hasAmenity, isLuxury, isModern, isFree, isHidden, n0, plural, rentOf, townOf, TOWNS, today, addDays as add, nightsOf as nights, WEEK, WEEK_NIGHTS } from "./homes.js";
import { COUNTRIES as COUNTRY_ROWS } from "../config/countries.js";

const COUNTRIES = COUNTRY_ROWS.map(([n]) => n);
const STAYS = { week: WEEK };
const chf0 = chf;
const toDate = (s) => new Date(`${s}T00:00:00Z`);
const toISO = (d) => d.toISOString().slice(0, 10);
const TOWN_KEYS = { "Davos Wolfgang": "wolfgang", "Davos Frauenkirch": "frauenkirch", "Davos Wiesen": "wiesen" };

export const ASKEX = 'Hello,\n\nWe are looking for a place in Davos for our delegation, 6 people, from 18 to 23 January 2027. We need at least 3 bedrooms and 2 bathrooms, parking, and good Wi-Fi. Our budget is up to CHF 25,000.\n\nIs a sauna possible?\n\nKind regards,\nAlex Example\nalex@example.com';
const ASKW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, ein: 1, eine: 1, zwei: 2, drei: 3, vier: 4, 'fünf': 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, 'zwölf': 12 };
export const ASKN = `(\\d{1,3}|${Object.keys(ASKW).join('|')})`;
export const askNum = s => ASKW[s] || +s;
const ASKM = '(jan(?:uary|uar)?|feb(?:ruary|ruar)?|mar(?:ch)?|märz|apr(?:il)?|may|mai|june?|juni|july?|juli|aug(?:ust)?|sept?(?:ember)?|o[ck]t(?:ober)?|nov(?:ember)?|de[cz](?:ember)?)\\b\\.?';
const askMonth = s => { const k = s.slice(0, 3); return { jan: 1, feb: 2, mar: 3, 'mär': 3, apr: 4, may: 5, mai: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, dez: 12 }[k]; };
/* [name, words in the message, what the property data says: true, false or null when it is not known] */
export const ASKWISH = [
  ['Parking', /parking|car park|garage|parkplatz|parkplätze/, (p) => hasParking(p)],
  ['Lift', /\b(lift|elevator|aufzug)\b/, (p) => hasLift(p)],
  ['Wi-Fi', /wi-?fi|wlan|internet/, (p) => hasAmenity(p, /wi-?fi|wlan|internet/)],
  ['Workspace', /work ?space|\bdesk\b|home office|arbeitsplatz/, (p) => hasAmenity(p, /work ?space|desk|office/)],
  ['Balcony', /balcony|terrace|balkon|terrasse/, (p) => hasAmenity(p, /balcony|terrace/)],
  ['Fireplace', /fire ?place|kamin|cheminée/, (p) => hasAmenity(p, /fire ?place|chemin/)],
  ['Dishwasher', /dish ?washer|geschirrspüler/, (p) => hasAmenity(p, /dish ?washer/)],
  ['Washing machine', /washing machine|laundry|waschmaschine/, (p) => hasAmenity(p, /washing machine|washer|laundry/)],
  ['Luxury', /luxur|high[- ]end|premium|exclusive/, (p) => isLuxury(p) || null],
  ['Modern', /\bmodern/, (p) => isModern(p) || null]
];
const ASKOTHER = [['sauna', /sauna/], ['pool', /\bpool\b|swimming/], ['hot tub', /jacuzzi|hot tub|whirlpool/], ['gym', /\bgym\b|fitness/], ['pets', /\b(pets?|dogs?|cats?|hund|haustier\w*)\b/], ['wheelchair access', /wheelchair|step-free|rollstuhl/], ['chauffeur', /chauffeur|\bdriver\b|limousine/], ['airport transfer', /airport|transfer|flughafen/], ['chef or catering', /\bchef\b|catering|\bcook\b/], ['security', /security|bodyguard/], ['meeting room', /meeting room|conference room|sitzungszimmer/], ['early check-in', /early check-?in/], ['late check-out', /late check-?out/]];
/* "no parking needed" and "we do not need a lift" are not wishes */
const askWants = (t, re) => { const m = re.exec(t); if (!m) return false; const before = t.slice(Math.max(0, m.index - 24), m.index).split(/[.,;\n]/).pop(), after = t.slice(m.index + m[0].length, m.index + m[0].length + 24).split(/[.,;\n]/)[0]; return !/\b(no|not|without|don.?t|kein\w*|ohne)\b/.test(before) && !/\bnot (needed|necessary|required|important)\b/.test(after); };

function askDates(t) {
  const iso = (y, m, d) => { const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; return m >= 1 && m <= 12 && d >= 1 && toISO(toDate(s)) === s ? s : null; };
  const safe = (y, m, d) => { try { return iso(y, m, d); } catch { return null; } }, year = y => y ? +y < 100 ? 2000 + +y : +y : 0;
  const D1 = '(\\d{1,2})(?:st|nd|rd|th|\\.)?', Y = '(?:,?\\s*(20\\d\\d))?', TO = '\\s*,?\\s*(?:-|to|till|until|through|and|bis|und|(?:and\\s+)?(?:leav\\w+|depart\\w*|check(?:ing)?[- ]?out)(?:\\s+on)?)\\s*(?:the\\s+)?';
  const found = []; let rest = t;
  const eat = (re, f) => { rest = rest.replace(new RegExp(re, 'g'), (m, ...a) => { const at = a.at(-2), r = f(a); if (!r) return m; r.forEach((x, i) => found.push({ at: at + i / 10, ...x })); return ' '.repeat(m.length); }); };
  eat('\\b(20\\d\\d)-(\\d\\d)-(\\d\\d)\\b', a => [{ y: +a[0], m: +a[1], d: +a[2] }]);
  eat(`\\b${D1}${TO}${D1}\\s*(?:of\\s+)?${ASKM}${Y}`, a => [{ d: +a[0], m: askMonth(a[2]), y: year(a[3]) }, { d: +a[1], m: askMonth(a[2]), y: year(a[3]) }]);
  eat(`\\b${ASKM}\\s*(?:the\\s+)?${D1}${TO}${D1}(?!\\d|\\s*(?:of\\s+)?${ASKM})${Y}`, a => [{ m: askMonth(a[0]), d: +a[1], y: year(a[3]) }, { m: askMonth(a[0]), d: +a[2], y: year(a[3]) }]);
  eat('\\b(\\d{1,2})\\.?\\s*-\\s*(\\d{1,2})[./](\\d{1,2})[./]?(20\\d\\d|\\d\\d)?(?!\\d)', a => +a[2] > 12 ? null : [{ d: +a[0], m: +a[2], y: year(a[3]) }, { d: +a[1], m: +a[2], y: year(a[3]) }]);
  eat('\\b(\\d{1,2})[./](\\d{1,2})(?:[./](20\\d\\d|\\d\\d)?)?(?!\\d|[\\s-]*(?:km|m²|zimmer|rooms?))', a => { const x = +a[0], z = +a[1]; return z <= 12 && x <= 31 ? [{ d: x, m: z, y: year(a[2]) }] : x <= 12 && z <= 31 ? [{ d: z, m: x, y: year(a[2]) }] : null; });
  eat(`\\b${D1}\\s*(?:of\\s+)?${ASKM}${Y}`, a => [{ d: +a[0], m: askMonth(a[1]), y: year(a[2]) }]);
  eat(`\\b${ASKM}\\s*(?:the\\s+)?${D1}(?!\\d)${Y}`, a => [{ m: askMonth(a[0]), d: +a[1], y: year(a[2]) }]);
  found.sort((a, b) => a.at - b.at);
  const nm = new RegExp(`\\b${ASKN}\\s*-?\\s*(?:nights?|nächte)\\b`).exec(rest), n = nm ? askNum(nm[1]) : /\b(a|one|1|full|whole|entire|eine) (week|woche)\b/.test(rest) ? 7 : 0;
  rest = rest.replace(new RegExp(`\\b${ASKN}\\s*-?\\s*(?:nights?|nächte)\\b`, 'g'), ' ');
  const [a, b] = found; let from = null, to = null, past = false;
  if (a) {
    if (!a.y && b?.y) { a.y = b.y; if (a.m > b.m) a.y--; }
    from = a.y ? safe(a.y, a.m, a.d) : [0, 1].map(i => safe(+today().slice(0, 4) + i, a.m, a.d)).find(x => x && x >= today()) || null;
    if (from && b) { to = b.y ? safe(b.y, b.m, b.d) : [0, 1].map(i => safe(+from.slice(0, 4) + i, b.m, b.d)).find(x => x && x > from) || null; }
    if (from && !to && n && n <= 90) to = add(from, n);
    if (from && from < today()) { past = true; from = to = null; }
    if (from && to && (to <= from || nights(from, to) > 90)) to = null;
  } else if (/\bwef\b|world economic forum/.test(t) && !/\b20(?!27)\d\d\b/.test(t)) { from = STAYS.week.from; to = STAYS.week.to; if (from < today()) from = to = null; }
  return { from, to, past, n, rest };
}

export function askRead(raw) {
  const mail = /[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[a-z]{2,}/i.exec(raw)?.[0] || '', tel = /(?:\+|\b00)[1-9][\d\s()./-]{6,18}\d/.exec(raw)?.[0].trim() || '';
  let t = raw.replace(mail, ' ').replace(tel, ' ').replace(/https?:\/\/\S+/g, ' ').normalize('NFC').toLowerCase().replace(/[–—−]/g, '-').replace(/[’‘`´]/g, "'").replace(/[\u00a0\u202f\t]/g, ' ');
  const words = t; t = t.replace(/\b(mon|tues?|wed(nes)?|thu(rs)?|fri|sat(ur)?|sun)(day)?\b,?|\b(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b,?/g, ' ').replace(/ +/g, ' ');
  const r = { from: null, to: null, guests: 0, beds: 0, baths: 0, town: '', walk: 0, budget: 0, wish: [], other: [], notes: [], who: '', mail, tel, country: '' };
  const d = askDates(t); Object.assign(r, { from: d.from, to: d.to }); t = d.rest;
  if (d.past) r.notes.push('The dates in the message are in the past. Please choose new ones.'); else if (d.from && !d.to) r.notes.push('Only one date was found. Please add the check-out.');
  /* budget */
  const CUR = "(chf|sfr\\.?|fr\\.|francs?|franken|eur|euros?|€|usd|us\\$|\\$|dollars?|gbp|£|pounds?)", AM = "(\\d{1,3}(?:[', .]\\d{3})+|\\d+)(?:[.,]\\d{1,2}(?!\\d))?(?:\\.-)?\\s*(k\\b|thousand\\b|tausend\\b)?";
  let money = null;
  t = t.replace(new RegExp(`${CUR}?\\s*${AM}(?:\\s*(?:-|to|bis)\\s*${CUR}?\\s*${AM})?\\s*${CUR}?(\\s*(?:per|a|pro|\\/)\\s*(?:night|nacht))?(\\s*(?:per person|pp\\b|p\\.p\\.|each|pro person))?(\\s*(?:per|a|pro|\\/)\\s*(?:night|nacht))?`, 'g'), (m, c1, a1, k1, c2, a2, k2, c3, n1, pp, n2, at, all) => {
    const cur = c1 || c2 || c3, near = /budget|maximum|max\b/.test(all.slice(Math.max(0, at - 32), at).split(/[\n;]/).pop()), a = a2 || a1;
    if (!cur && !near) return m;
    let v = +a.replace(/[', .]/g, '') * (k2 || (a2 ? '' : k1) ? 1000 : 1); if (!cur && !k1 && !k2 && (v < 1000 || /^20\d\d$/.test(a))) return m;
    if (!money && v >= 50) money = { v, cur: cur || 'chf', night: !!(n1 || n2), pp: !!pp };
    return ' ';
  });
  /* people */
  const cnt = re => { const m = new RegExp(re).exec(t); return m ? askNum(m[1]) : 0; }, ad = cnt(`\\b${ASKN}\\s+(?:adults?|erwachsene)`), ch = cnt(`\\b${ASKN}\\s+(?:children|child|kids?|kinder|kind)\\b`);
  const PPL = '(?:people|persons?|guests?|pax|delegates?|travell?ers?|participants?|executives?|colleagues|members|vips?|men|women|personen|gäste|leute|teilnehmer|of us)\\b';
  r.guests = ad ? ad + ch : cnt(`\\b(?:\\d{1,3}\\s*(?:-|to|or|bis|oder)\\s*)?${ASKN}[ -]+(?:[a-z]+ )?${PPL}`) || cnt(`\\b(?:party|group|team|delegation|family|gruppe|familie) (?:of|von)(?: about| around)? ${ASKN}\\b`) + ch;
  /* rooms: a Swiss 3.5-room home has 2 bedrooms and a living room */
  const kind = '(?:(?:large|big|double|single|separate|private|en-?suite|own|proper) ){0,2}', swiss = /\b(\d)[.,]5[- ]*(?:zimmer|rooms?)/.exec(t), code = /\b(\d{1,2})\s?b(?:r|ed)?\s?(\d{1,2})\s?b(?:a|ath)?\b/.exec(t);
  r.beds = code ? +code[1] : swiss ? Math.max(1, swiss[1] - 1) : cnt(`\\b${ASKN}(?:\\s*(?:-|to|or|bis|oder)\\s*\\d{1,2})?[ -]*${kind}(?:bed ?rooms?|br|bdrms?|schlafzimmer)\\b`) || cnt(`\\b${ASKN}[ -]bed (?:apartment|flat|house|home|chalet|place)`) || cnt(`\\b${ASKN}(?:\\s*(?:-|to|or|bis|oder)\\s*\\d{1,2})?[ -]+${kind}(?:rooms?|zimmer)\\b`);
  r.baths = code ? +code[2] : cnt(`\\b${ASKN}(?:\\s*(?:-|to|or|bis|oder)\\s*\\d{1,2})?[ -]*${kind}(?:bath ?rooms?|baths?|badezimmer|bäder)\\b`);
  if (r.guests && /(own|private|separate) (bed ?)?room (each|for each|for every)|(bed ?)?room each|single occupancy|(each|everyone|every (guest|person|delegate))[^.\n]{0,24}(own|private|separate) (bed ?)?room|(bed ?)?room per (person|guest|delegate)/.test(t)) r.beds = Math.max(r.beds, r.guests);
  if (r.guests > 300) r.guests = 0; if (r.beds > 100) r.beds = 0; if (r.baths > 100) r.baths = 0;
  if (money) {
    const n = r.from && r.to ? nights(r.from, r.to) : d.n || 0; let v = money.v, ok = true;
    if (money.night) n ? v *= n : ok = false; if (money.pp) r.guests ? v *= r.guests : ok = false;
    if (!/^(chf|sfr|fr|franc|franken)/.test(money.cur)) r.notes.push(`The budget is in another currency (${money.cur.toUpperCase()} ${money.v.toLocaleString('de-CH')}). Please type it in CHF.`);
    else if (!ok) r.notes.push(`The budget is ${chf0(money.v)}${money.pp ? ' per person' : ''}${money.night ? ' per night' : ''}. Please add the total.`);
    else r.budget = Math.round(v);
  }
  /* place */
  const no = x => new RegExp(`\\b(not|except|nicht|avoid)( in| near)? ${x}`).test(words), towns = TOWNS.filter(x => { const s = x.toLowerCase(), k = TOWN_KEYS[x] || s.replace('davos ', ''); return new RegExp(`\\b${k}\\b`).test(words) && !no(s) && !no(k); });
  if (towns.length === 1) r.town = towns[0]; else if (towns.length > 1) r.notes.push(`Several places are mentioned: ${towns.join(', ')}.`);
  const wk = /\b(\d{1,2})(?:\s*-\s*(\d{1,2}))?[ -]*min(?:utes?|uten)?\b[^.\n]{0,24}(walk|foot|fuss|fuß)/.exec(words) || /walk[^.\n]{0,24}?\b(\d{1,2})(?:\s*-\s*(\d{1,2}))?[ -]*min/.exec(words);
  if (wk) r.walk = +(wk[2] || wk[1]); else if (/walking distance|(near|close|next)( to)?[^.\n]{0,24}(congress|kongress|\bwef\b)|nahe[^.\n]{0,16}kongress/.test(words)) r.walk = 15;
  r.wish = ASKWISH.filter(([, re]) => askWants(words, re)).map(x => x[0]); r.other = ASKOTHER.filter(([, re]) => askWants(words, re)).map(x => x[0]);
  /* who wrote it: the line after the greeting at the end */
  const s = [...raw.matchAll(/(?:regards|sincerely|thanks|thank you|cheers|wishes|grüssen?|grüßen?|gruss|gruß)[^\n]{0,24}\n+\s*([^\n]+)/gi)].at(-1)?.[1].trim() || '';
  if (s && s.length <= 40 && !/[@\d:/]/.test(s) && s.split(/\s+/).length <= 5) r.who = s.replace(/[<>,.]+/g, '').trim();
  const body = s ? raw.slice(0, raw.lastIndexOf(s)) : raw, abbr = /\b(USA|UK|UAE)\b/.exec(body)?.[1];
  r.country = abbr ? { USA: 'United States', UK: 'United Kingdom', UAE: 'United Arab Emirates' }[abbr] : COUNTRIES.find(c => c !== 'Switzerland' && new RegExp(`(^|[^\\p{L}])${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u').test(body)) || '';
  return r;
}
export const askEmpty = r => !r.from && !r.guests && !r.beds && !r.baths && !r.town && !r.walk && !r.budget && !r.wish.length;


/* ---------- ranking ---------- */
/** Rent for the asked nights, worked out from the week price; exact only for the WEF week itself. */
export function askRent(p, r) {
  const w = rentOf(p);
  if (w == null) return null;
  const n = r.from && r.to ? nights(r.from, r.to) : WEEK_NIGHTS;
  return Math.round((w / WEEK_NIGHTS) * n);
}
const capOf = (p) => n0(p.maxGuests) || Math.max(1, n0(p.bedrooms)) * 2; // used for searching only
const inWeek = (r) => !r.from || !r.to || (r.from >= WEEK.from && r.to <= WEEK.to);

export function askCheck(p, r, showPrices = true) {
  const c = [], put = (w, ok, t) => c.push({ w, ok, t });
  const beds = n0(p.bedrooms), baths = n0(p.bathrooms), guests = n0(p.maxGuests);
  if (r.guests) {
    if (!guests) put(6, capOf(p) >= r.guests ? null : false, capOf(p) >= r.guests ? "Guests to confirm" : plural(beds, "bedroom"));
    else put(6, guests >= r.guests, guests >= r.guests ? `Sleeps ${guests}` : `Sleeps ${guests} of ${r.guests}`);
  }
  if (r.beds) put(5, beds ? beds >= r.beds : /studio/i.test(p.propertyType || "") ? false : null, !beds ? (/studio/i.test(p.propertyType || "") ? "Studio" : "Bedrooms to confirm") : beds >= r.beds ? plural(beds, "bedroom") : `${beds} of ${plural(r.beds, "bedroom")}`);
  if (r.baths) put(2, baths ? baths >= r.baths : null, !baths ? "Bathrooms to confirm" : baths >= r.baths ? plural(baths, "bath") : `${baths} of ${plural(r.baths, "bath")}`);
  if (r.budget && showPrices) { const m = askRent(p, r); put(4, m == null ? null : m <= r.budget, m == null ? "Price to confirm" : m <= r.budget ? "Within budget" : `${chf(m - r.budget)} over budget`); }
  if (r.town) { const t = townOf(p), known = TOWNS.includes(t); put(3, t === r.town ? true : known ? false : null, known ? t : "Part of Davos to confirm"); }
  if (r.walk) { const km = congressKm(p), m = km == null ? null : walkMin(km); put(2, m == null ? null : m <= r.walk, m == null ? "Walk to confirm" : `${m} min walk`); }
  if (p.stage === "offered") put(1, null, "Offered to another client");
  if (!inWeek(r)) put(1.5, null, "Dates to confirm");
  r.wish.forEach((w) => { const v = ASKWISH.find((x) => x[0] === w)[2](p); put(1, v, v ? w : v === false ? `${w} not listed` : `${w} to confirm`); });
  const miss = c.filter((x) => x.ok === false), open = c.filter((x) => x.ok === null);
  return { p, c, miss, open, big: miss.every((x) => x.w < 5), score: miss.reduce((s, x) => s + x.w, 0) + open.reduce((s, x) => s + x.w * 0.3, 0) + Math.max(0, beds - (r.beds || 0)) * 0.05 + (congressKm(p) || 0) * 0.01 };
}

export function askFind(properties, r, showPrices = true) {
  const all = properties.filter((p) => !isHidden(p) && isFree(p)).map((p) => askCheck(p, r, showPrices)).sort((a, b) => a.score - b.score);
  const team = [];
  let short = false;
  if ((r.guests || r.beds) && all.length && !all.some((x) => x.big)) { // no single home is big enough: the fewest homes that are, together
    const pool = all.map((x) => ({ ...x, s: x.miss.filter((m) => m.w < 5).length })).sort((a, b) => a.s - b.s);
    let g = r.guests, b = r.beds;
    const bd = (x) => n0(x.p.bedrooms);
    while ((g > 0 || b > 0) && pool.length && team.length < 30) {
      const last = pool.filter((x) => capOf(x.p) >= g && bd(x) >= b).sort((x, y) => x.s - y.s || bd(x) - bd(y))[0];
      const worth = (x) => Math.min(capOf(x.p) / (r.guests || 1) + bd(x) / (r.beds || 1), 9);
      const next = last || [...pool].sort((x, y) => worth(y) - worth(x) || x.s - y.s)[0];
      team.push(next); pool.splice(pool.indexOf(next), 1); g -= capOf(next.p); b -= bd(next);
    }
    short = g > 0 || b > 0;
  }
  return { all, team, short, good: all.filter((x) => !x.miss.length).length };
}
export { capOf };
