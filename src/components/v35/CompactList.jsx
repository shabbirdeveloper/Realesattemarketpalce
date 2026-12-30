import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Ic from "./Ic.jsx";
import StageBadge from "../StageBadge.jsx";
import AddToDelegationButton from "../AddToDelegationButton.jsx";
import { useFullAccess } from "../AgentLock.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { usePdfFormat } from "../PdfFormatPicker.jsx";
import { useSelected, addSelected, removeSelected, MAX_SELECTED } from "../../utils/selection.js";
import { stageGroup } from "../../utils/filterProperties.js";
import { NAT, chf, priceParts, rentOf, congressKm, walkMin, carMin, townOf, TOWNS, sizeKey, sizeCode, isLuxury, isModern, isHotel, isFree, n0, plural, span, WEEK, WEEK_NIGHTS, VAT, DEPOSIT } from "../../utils/homes.js";

/* The client's own price list inside Rebook (v35 "Compact"): tabs, towns, "1. Choose size", "2. Sort by" both ways,
   then one row per property with rent, VAT, refundable deposit and total. Works on whatever the page filters leave. */

const STEP = 50;
const TABS = [
  ["photos", "With photos", (p) => (p.gallery || []).length > 0],
  ["none", "No photos", (p) => !(p.gallery || []).length],
  ["lux", "Premium luxury", isLuxury],
  ["modern", "Modern", isModern],
];
const SIZES = [["studio", "Studio"], ...[1, 2, 3, 4, 5].map((n) => [String(n), plural(n, "bedroom")]), ["6", "6+ bedrooms"]];
const SHORT = { "Davos Wolfgang": "Wolfgang", "Davos Frauenkirch": "Frauenkirch", "Davos Wiesen": "Wiesen" };
const SORTS = [
  ["serial", "Serial number", null, ["Lowest first", "Highest first"]],
  ["name", "Alphabetical", (p) => p.title, ["A to Z", "Z to A"]],
  ["walk", "Walking distance to Congress", congressKm, ["Nearest first", "Farthest first"]],
  ["town", "Davos Platz / Dorf", (p) => { const i = ["Davos Platz", "Davos Dorf"].indexOf(townOf(p)); return i < 0 ? null : i; }, ["Platz first", "Dorf first"]],
  ["price", "Price", rentOf, ["Lowest first", "Highest first"]],
];
const START = { tab: "photos", avail: false, hotel: false, town: "", size: "" };
const Tri = ({ up }) => <svg viewBox="0 0 10 8" aria-hidden="true"><path d={up ? "M5 0l5 8H0z" : "M5 8L0 0h10z"} /></svg>;

/** properties: after the page filters · all: the whole list (for the fixed serial numbers) */
export default function CompactList({ properties, all }) {
  const { full } = useFullAccess();
  const { role } = useAuth();
  const navigate = useNavigate();
  const [pickFormat, pdfPicker] = usePdfFormat();
  const canTick = role === "admin" || role === "agent";
  const selected = useSelected();
  const inSel = useMemo(() => new Set(selected), [selected]);
  const [c, setC] = useState(START);
  const [sort, setSort] = useState({ by: "serial", dir: 1 });
  const [n, setN] = useState(STEP);
  useEffect(() => { setN(STEP); }, [c, sort, properties]);

  // oldest listing = No. 1, so a number stays the same when new ones are added
  const serial = useMemo(() => {
    const t = (p) => Date.parse(p.createdAt || "") || 0;
    return new Map([...all].sort((a, b) => t(a) - t(b) || NAT.compare(a.id, b.id)).map((p, i) => [p.id, i + 1]));
  }, [all]);

  const d = useMemo(() => {
    const base = properties.filter((p) => (!c.avail || stageGroup(p.stage) === "available") && (!c.hotel || isHotel(p)));
    const inTab = base.filter(TABS.find((t) => t[0] === c.tab)[2]);
    const inTown = inTab.filter((p) => !c.town || townOf(p) === c.town);
    const rows = inTown.filter((p) => !c.size || sizeKey(p) === c.size);
    const get = SORTS.find((s) => s[0] === sort.by)[2] || ((p) => serial.get(p.id));
    const key = new Map(rows.map((p) => [p.id, get(p)]));
    rows.sort((a, b) => {
      const x = key.get(a.id), y = key.get(b.id), e = x == null, f = y == null;
      return (e || f ? e - f : (typeof x === "string" ? NAT.compare(x, y) : x - y) * sort.dir) || serial.get(a.id) - serial.get(b.id);
    });
    const count = (ls, f) => ls.reduce((s, p) => s + (f(p) ? 1 : 0), 0);
    return {
      rows, all: inTab.length,
      tabs: TABS.map((t) => count(properties, t[2])),
      towns: TOWNS.map((t) => [t, count(inTab, (p) => townOf(p) === t)]),
      region: count(inTab, (p) => !TOWNS.includes(townOf(p))),
      sizes: Object.fromEntries(SIZES.map(([k]) => [k, count(inTown, (p) => sizeKey(p) === k)])),
      hotels: properties.some(isHotel),
    };
  }, [properties, c, sort, serial]);

  const btn = (key, text, on, off, act, cls) => (
    <button key={key} type="button" className={cls} aria-pressed={on} disabled={off && !on} onClick={act}>{text}</button>
  );
  const active = c.avail || c.hotel || c.town || c.size || c.tab !== "photos";
  const tick = (id) => {
    if (inSel.has(id)) return removeSelected(id);
    if (selected.length >= MAX_SELECTED) return alert(`At most ${MAX_SELECTED} properties at once.`);
    addSelected([id]);
  };
  const pdf = async (p) => {
    const fmt = await pickFormat(p.title);
    if (fmt) navigate(`/brochure/${p.slug}?download=1&format=${fmt}`);
  };
  const shown = d.rows.slice(0, n);

  return (
    <div className="v35">
      {pdfPicker}
      <div className="clist">
        <div className="cpanel">
          <div className="ctabs" role="group" aria-label="Show">
            {TABS.map(([k, t], i) => btn(k, <>{t} <i>({d.tabs[i]})</i></>, c.tab === k, !d.tabs[i], () => setC({ ...c, tab: k, town: "", size: "" })))}
          </div>
          <div className="cline ctog">
            {btn("a", "Available only", c.avail, false, () => setC({ ...c, avail: !c.avail }), "green")}
            {btn("h", "Hotel rooms", c.hotel, !d.hotels, () => setC({ ...c, hotel: !c.hotel }), "blue")}
          </div>
          <div className="cline ctown" role="group" aria-label="Town">
            {btn("", <>All towns <i>({d.all})</i></>, !c.town, false, () => setC({ ...c, town: "", size: "" }))}
            {d.towns.map(([t, k]) => btn(t, <>{SHORT[t] || t} <i>({k})</i></>, c.town === t, !k, () => setC({ ...c, town: t, size: "" })))}
          </div>
          <h3>1. Choose size</h3>
          <div className="csizes" role="group" aria-label="Size">
            {btn("", "All", !c.size, false, () => setC({ ...c, size: "" }))}
            {SIZES.map(([k, t]) => btn(k, t, c.size === k, !d.sizes[k], () => setC({ ...c, size: k })))}
          </div>
          <h3>2. Sort by</h3>
          <div className="csorts" role="group" aria-label="Sort by">
            {SORTS.filter(([k]) => full || k !== "price").map(([k, t, , w]) => {
              const on = sort.by === k;
              return (
                <div key={k} className={`csort ${on ? "on" : ""}`}>
                  <button type="button" onClick={() => setSort({ by: k, dir: on ? -sort.dir : 1 })}>{t}</button>
                  {[1, -1].map((v, j) => (
                    <button key={v} type="button" aria-pressed={on && sort.dir === v} aria-label={`${t}, ${w[j]}`} title={w[j]} onClick={() => setSort({ by: k, dir: v })}><Tri up={v === 1} /></button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        <div className="ccount">
          <p role="status"><b>{plural(d.rows.length, "property")}</b>{active && <button type="button" className="vtext" onClick={() => setC(START)}>Clear all</button>}</p>
          <small>{full ? `Prices in CHF for ${WEEK_NIGHTS} nights, ${span(WEEK.from, WEEK.to)}. ` : ""}Offered: a client already holds an offer for this property.</small>
        </div>

        {shown.length ? (
          <div className="crows" role="list">
            {shown.map((p) => {
              const pr = full ? priceParts(p) : null, km = congressKm(p), free = isFree(p);
              const facts = [SHORT[townOf(p)] || townOf(p), p.propertyType, n0(p.bedrooms) ? plural(n0(p.bedrooms), "bed") : "", n0(p.bathrooms) ? plural(n0(p.bathrooms), "bath") : "", n0(p.maxGuests) ? `up to ${plural(n0(p.maxGuests), "guest")}` : ""].filter(Boolean).join(" · ");
              return (
                <div key={p.id} role="listitem" className={`crow ${inSel.has(p.id) ? "picked" : ""}`}>
                  <span className="cno" aria-label={`Number ${serial.get(p.id)}`}>{serial.get(p.id)}</span>
                  <div className="cmain">
                    <Link to={`/property/${p.slug}`}>{p.vendorCode && <i>{p.vendorCode}</i>}<b>{p.title}</b>{sizeCode(p) && <em>{sizeCode(p)}</em>}</Link>
                    <small><span>{facts}</span>{km != null && <span>{walkMin(km)} min walk to Congress · {carMin(km)} min by car</span>}</small>
                    {p.notice && <p>{p.notice}</p>}
                  </div>
                  <div className="cprice">
                    {!full ? null : pr ? (
                      <>
                        <b>{chf(pr.rent)}</b>
                        <dl>
                          <div><dt>VAT {VAT}%</dt><dd>{chf(pr.vat)}</dd></div>
                          <div><dt>Refundable deposit {DEPOSIT}%</dt><dd>{chf(pr.dep)}</dd></div>
                          <div className="ctot"><dt>Total</dt><dd>{chf(pr.total)}</dd></div>
                        </dl>
                      </>
                    ) : <b className="none">Price on request</b>}
                  </div>
                  <div className="cstat">{isLuxury(p) && <span className="clux">Luxury</span>}<StageBadge stage={p.stage || "available"} id={p.id} /></div>
                  <div className="cacts">
                    {free && <AddToDelegationButton property={p} variant="custom" requestBook label={`Request booking: ${p.title}`} className="vbtn gold">Request booking</AddToDelegationButton>}
                    <div>
                      {full && <button type="button" className="cpdf" onClick={() => pdf(p)} aria-label={`PDF of ${p.title}`}><Ic n="pdf" />PDF</button>}
                      {canTick && (
                        <label className="cpick"><input type="checkbox" checked={inSel.has(p.id)} onChange={() => tick(p.id)} aria-label={`Select ${p.title}`} /><span aria-hidden="true"><Ic n="tick" /></span>Select</label>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="vempty"><p>No property matches these choices.</p><button type="button" className="vbtn gold" onClick={() => setC(START)}>Clear all</button></div>
        )}
        {d.rows.length > shown.length && (
          <div className="gmore"><p>Showing {shown.length} of {plural(d.rows.length, "property")}</p><button type="button" className="vpill" onClick={() => setN(n + STEP)}>Show {Math.min(STEP, d.rows.length - shown.length)} more</button></div>
        )}
      </div>
    </div>
  );
}
