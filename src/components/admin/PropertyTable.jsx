import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Copy, Check, FileText, Pencil, Trash2, Star, ArrowUp, ArrowDown } from "lucide-react";
import { supabase, isSupabaseConfigured } from "../../lib/supabase.js";
import { deleteProperty } from "../../services/properties.js";
import { patchProperty, dropProperty } from "../../hooks/useProperties.js";
import { imgUrl } from "../../utils/media.js";
import { NAT, rentOf, n0, congressKm, hasLift } from "../../utils/homes.js";
import { bathText, checkEnsuite, floorFact, floorKind, roomError } from "../../utils/rooms.js";
import { FloorSelect } from "../FloorFields.jsx";
import StageBadge from "../StageBadge.jsx";
import { usePropertySources } from "../../hooks/usePropertySources.js";
import { cleanLink, hasSource, siteOf } from "../../utils/propertySource.js";
import ReportPropertyButton from "../ReportPropertyButton.jsx";

/* The one property table (admin): used on Admin → Properties and on the Properties page ("Table" view).
   It joins the old "Listings" and "Property Table" screens: ID and visibility change in place, private link,
   allocation PDF, report, edit on the property page, delete. */

const STEP = 60;
const visOf = (p) => (p.visiblePublic !== false ? "public" : p.visibleAgents !== false ? "agents" : "admin");
const VIS_LOOK = { public: "border-[#bfdccd] bg-[#e6f2ec] text-[#14573a]", agents: "border-[#e3d1a8] bg-[#f3ead7] text-[#5f4717]", admin: "border-[#d8d2c5] bg-[#e7e2d7] text-[#4b4740]" };
const COLS = [
  ["title", "Property", (p) => p.title],
  ["location", "Location", (p) => p.location || ""],
  ["type", "Type", (p) => p.propertyType || ""],
  ["beds", "Beds", (p) => n0(p.bedrooms)],
  ["baths", "Baths", (p) => n0(p.bathrooms)],
  ["guests", "Guests", (p) => n0(p.maxGuests)],
  ["lift", "Lift", (p) => { const l = hasLift(p); return l == null ? null : l ? "Yes" : "No"; }],
  ["floor", "Floor / Floors", (p) => (floorFact(p) ? (floorKind(p.propertyType) === "floor" ? p.floorNumber : p.numberOfFloors) : null)],
  ["km", "Congress", congressKm],
  ["price", "Price", rentOf],
];
/** Company, owner and link of a property (admin only). */
function Source({ p, s }) {
  const edit = `/admin/edit/${p.slug}#source`, site = s ? siteOf(s.referenceLink) : "";
  if (!hasSource(s)) return <Link to={edit} className="text-[13px] font-semibold text-[#765920] hover:underline" aria-label={`Add source and owner of ${p.title}`}>Add</Link>;
  return (
    <div className="w-[170px] text-[13px] leading-snug">
      {s.companyName && <Link to={edit} title={s.companyName} className="block truncate font-semibold text-charcoal hover:underline">{s.companyName}</Link>}
      {s.ownerName && <Link to={edit} title={s.ownerName} className="block truncate text-[#4b4740] hover:underline">{s.ownerName}</Link>}
      {site && <a href={cleanLink(s.referenceLink).value} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" title={s.referenceLink} className="block truncate text-[#765920] underline underline-offset-2">{site}</a>}
    </div>
  );
}
const act = "grid h-9 w-9 flex-none place-items-center rounded-full border border-[#e0dbd0] bg-white text-charcoal/70 transition hover:border-gold hover:text-[#765920] disabled:opacity-40";

/** rows: the properties to show · onPatch / onRemove: tell the page about a change (optional) */
export default function PropertyTable({ rows, onPatch, onRemove }) {
  const sources = usePropertySources();
  const [n, setN] = useState(STEP);
  const [sort, setSort] = useState({ by: "", dir: 1 });
  const [sel, setSel] = useState({});
  const [copied, setCopied] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [title, setTitle] = useState("Allocation List");
  const [dates, setDates] = useState("");
  const [making, setMaking] = useState(false);
  useEffect(() => { setN(STEP); }, [rows.length, sort]);

  const list = useMemo(() => {
    const get = COLS.find((c) => c[0] === sort.by)?.[2];
    if (!get) return rows;
    return [...rows].sort((a, b) => {
      const x = get(a), y = get(b), e = x == null, f = y == null; // missing values always last
      return e || f ? e - f : (typeof x === "string" ? NAT.compare(x, y) : x - y) * sort.dir;
    });
  }, [rows, sort]);
  const chosen = rows.filter((p) => sel[p.id]);

  const write = async (p, row, patch) => {
    setErr("");
    const { data, error } = await supabase.from("properties").update(row).eq("id", p.id).select("id");
    if (error || !data?.length) { setErr(`${p.title}: ${(error && (roomError(error.message) || (/floor_number|number_of_floors|ensuite_bathrooms/.test(error.message) && "run supabase/schema_rooms_fix34.sql in the Supabase SQL Editor first.") || error.message)) || "you are not allowed to change this property."}`); return false; }
    patchProperty(p.id, patch);
    onPatch?.(p.id, patch);
    return true;
  };
  const saveCode = (p, el) => {
    const code = el.value.trim() || null;
    if (code === (p.propertyCode || null)) return;
    write(p, { property_code: code }, { propertyCode: code }).then((ok) => { if (!ok) el.value = p.propertyCode || ""; });
  };
  const COLUMN = { floorNumber: "floor_number", numberOfFloors: "number_of_floors" };
  const setFloor = (p, k, v) => write(p, { [COLUMN[k]]: v }, { [k]: v });
  const saveEnsuite = (p, el) => {
    const t = el.value.trim(), now = p.ensuiteBathrooms ?? "", back = () => { el.value = now; };
    if (t === String(now)) return;
    const bad = checkEnsuite(t, p.bathrooms); if (bad) { setErr(`${p.title}: ${bad}`); back(); return; }
    const v = t === "" ? null : Number(t); write(p, { ensuite_bathrooms: v }, { ensuiteBathrooms: v }).then((ok) => { if (!ok) back(); });
  };
  const setVis = (p, v) => write(p, { visible_public: v === "public", visible_agents: v !== "admin" }, { visiblePublic: v === "public", visibleAgents: v !== "admin" });
  const makeLink = async (p, days) => {
    const { data, error } = await supabase.rpc("create_property_link", { p_property: p.id, p_days: days });
    if (error) throw error;
    return `${window.location.origin}/p/${data}`;
  };
  const copy = async (p) => {
    setErr("");
    try { await navigator.clipboard.writeText(await makeLink(p, 90)); setCopied(p.id); setTimeout(() => setCopied(""), 2500); }
    catch (e) { setErr(e.message || "Could not make the link."); }
  };
  const remove = async (p) => {
    if (!window.confirm(`Delete "${p.title}"? This cannot be undone.`)) return;
    setBusy(p.id); setErr("");
    try { await deleteProperty(p.id); dropProperty(p.id); onRemove?.(p.id); } catch (e) { setErr(e.message || "Delete failed."); }
    setBusy("");
  };
  const allocation = async () => {
    setMaking(true); setErr("");
    try {
      const out = [];
      for (const p of chosen) {
        const c = (p.nearbyPlaces || []).find((x) => `${x.type} ${x.name}`.toLowerCase().includes("congress"));
        out.push({
          code: p.propertyCode || null, title: p.title, bedrooms: p.bedrooms, bathrooms: bathText(p), floor: floorFact(p)?.line || "", congress: c ? `${c.distance} to Congress Center` : null,
          description: p.shortDescription || p.fullDescription || "", price: p.price, link: await makeLink(p, 180).catch(() => null), // the link is optional
        });
      }
      sessionStorage.setItem("sp_allocation", JSON.stringify({ title: title || "Allocation List", dates, rows: out }));
      window.open("/allocation-list", "_blank");
    } catch (e) { setErr(e.message || "Could not make the list."); }
    setMaking(false);
  };

  const shown = list.slice(0, n);
  const head = (k, t) => {
    const on = sort.by === k, A = sort.dir === 1 ? ArrowUp : ArrowDown;
    return (
      <th key={k} aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className="px-3 py-1.5 text-left">
        <button type="button" onClick={() => setSort({ by: k, dir: on ? -sort.dir : 1 })} className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap font-bold hover:text-charcoal">{t}{on && <A className="h-3.5 w-3.5" />}</button>
      </th>
    );
  };

  return (
    <div>
      {chosen.length > 0 && (
        <div className="mb-4 flex flex-wrap items-end gap-3 rounded-[20px] border border-[#e3d1a8] bg-[#fbf4e4] p-4">
          <label className="text-xs font-semibold text-charcoal/60">List title
            <input className="field-luxe mt-1 w-full py-2.5 sm:w-56" value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="text-xs font-semibold text-charcoal/60">Rental dates
            <input className="field-luxe mt-1 w-full py-2.5 sm:w-56" placeholder="16.01.–23.01.2027" value={dates} onChange={(e) => setDates(e.target.value)} />
          </label>
          <button type="button" disabled={making} onClick={allocation} className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gold px-5 text-sm font-bold text-charcoal hover:bg-[#c7a25c] disabled:opacity-50">
            <FileText className="h-4 w-4" />{making ? "Making links…" : `Allocation PDF (${chosen.length})`}
          </button>
          <button type="button" onClick={() => setSel({})} className="min-h-[44px] text-sm font-semibold underline underline-offset-4">Clear</button>
        </div>
      )}
      {err && <p role="alert" className="mb-3 rounded-xl bg-[#fbece8] px-4 py-3 text-sm font-semibold text-[#8e3323]">{err}</p>}

      <div className="overflow-x-auto rounded-[20px] border border-[#e0dbd0] bg-[#fcfbf7]">
        <table className="w-full min-w-[1400px] text-sm">
          <thead>
            <tr className="border-b border-[#e0dbd0] bg-[#f1ece2] text-[12px] text-[#625d54]">
              <th className="py-1.5 pl-4 pr-1"><input type="checkbox" aria-label="Select all shown" className="h-4 w-4 accent-[#1a1a1a]" checked={shown.length > 0 && shown.every((p) => sel[p.id])}
                onChange={(e) => { const v = e.target.checked; setSel((s) => ({ ...s, ...Object.fromEntries(shown.map((p) => [p.id, v])) })); }} /></th>
              {head(...COLS[0].slice(0, 2))}
              {sources && <th className="px-3 py-1.5 text-left font-bold" title="Only admins see this">Source and owner</th>}
              {COLS.slice(1).map(([k, t]) => head(k, t))}
              <th className="px-3 py-1.5 text-left font-bold">Status</th>
              <th className="px-3 py-1.5 text-left font-bold">Visible to</th>
              <th className="px-4 py-1.5 text-right font-bold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => {
              const km = congressKm(p);
              return (
                <tr key={p.id} className="border-b border-[#ece7dc] last:border-0 hover:bg-[#f6f3ec]">
                  <td className="py-2.5 pl-4 pr-1"><input type="checkbox" aria-label={`Select ${p.title}`} className="h-4 w-4 accent-[#1a1a1a]" checked={!!sel[p.id]} onChange={(e) => setSel((s) => ({ ...s, [p.id]: e.target.checked }))} /></td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-3">
                      {p.gallery?.[0] ? <img loading="lazy" src={imgUrl(p.gallery[0], 200)} alt="" className="h-11 w-[60px] flex-none rounded-lg bg-mist object-cover" /> : <span className="h-11 w-[60px] flex-none rounded-lg bg-mist" />}
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5">
                          <Link to={`/property/${p.slug}`} className="block max-w-[210px] truncate font-bold text-charcoal hover:underline">{p.title}</Link>
                          {p.featured && <Star aria-label="Featured" className="h-3.5 w-3.5 flex-none fill-gold text-gold" />}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#625d54]">
                          {p.vendorCode && <span className="rounded whitespace-nowrap bg-charcoal px-1.5 text-[10px] font-bold leading-[18px] text-white">{p.vendorCode}</span>}
                          <input defaultValue={p.propertyCode || ""} key={p.propertyCode || ""} placeholder="ID" aria-label={`ID of ${p.title}`} title="Property ID — type and leave the field to save" maxLength={20}
                            onBlur={(e) => saveCode(p, e.target)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                            className="h-[20px] w-14 rounded border border-transparent bg-[#f3ead7] px-1 text-center text-[11px] font-bold text-[#765920] outline-none placeholder:text-[#765920]/40 focus:border-gold focus:bg-white" />
                          <span className="block max-w-[150px] truncate">{p.address}</span>
                        </p>
                      </div>
                    </div>
                  </td>
                  {sources && <td className="px-3 py-2.5"><Source p={p} s={sources.get(p.id)} /></td>}
                  <td className="whitespace-nowrap px-3 py-2.5 text-[#4b4740]">{p.location}</td>
                  <td className="px-3 py-2.5 text-[#4b4740]">{p.propertyType}</td>
                  <td className="px-3 py-2.5">{n0(p.bedrooms) || "–"}</td>
                  <td className="px-3 py-2.5">
                    <span className="block">{n0(p.bathrooms) || "–"}</span>
                    {n0(p.bathrooms) > 0 && <label className="mt-0.5 flex items-center gap-1 whitespace-nowrap text-[11.5px] text-[#6b665c]">En-suite
                      <input key={p.ensuiteBathrooms ?? "x"} defaultValue={p.ensuiteBathrooms ?? ""} placeholder="–" inputMode="numeric" maxLength={3} aria-label={`En-suite bathrooms of ${p.title}`} title="Type and leave the field to save"
                        onBlur={(e) => saveEnsuite(p, e.target)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                        className="h-[20px] w-8 rounded border border-transparent bg-[#f3ead7] px-1 text-center text-[11.5px] font-bold text-[#5f4717] outline-none placeholder:text-[#765920]/40 focus:border-gold focus:bg-white" /></label>}
                  </td>
                  <td className="px-3 py-2.5">{n0(p.maxGuests) || "–"}</td>
                  <td className="px-3 py-2.5 text-[#4b4740]">{hasLift(p) == null ? "–" : hasLift(p) ? "Yes" : "No"}</td>
                  <td className="px-3 py-2.5"><FloorSelect type={p.propertyType} floorNumber={p.floorNumber} numberOfFloors={p.numberOfFloors} onChange={(k, v) => setFloor(p, k, v)} aria-label={`${floorKind(p.propertyType) === "floors" ? "Number of Floors" : "Floor"} of ${p.title}`}
                    title={floorKind(p.propertyType) === "floors" ? "Number of Floors" : "Floor"} className={`h-8 w-[128px] cursor-pointer rounded-lg border border-[#e0dbd0] bg-white px-2 text-[13px] ${floorFact(p) ? "font-semibold text-charcoal" : "text-[#6b665c]"}`} /></td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-[#4b4740]">{km != null ? `${km} km` : "–"}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold">{p.price || "–"}</td>
                  <td className="px-3 py-2.5"><StageBadge stage={p.stage || "available"} className="!px-2.5 !py-1 !text-[11.5px]" /></td>
                  <td className="px-3 py-2.5">
                    <select value={visOf(p)} aria-label={`Who can see ${p.title}`} onChange={(e) => setVis(p, e.target.value)} className={`h-8 cursor-pointer rounded-full border px-2.5 text-xs font-bold ${VIS_LOOK[visOf(p)]}`}>
                      <option value="public">Everyone</option><option value="agents">Agents only</option><option value="admin">Admin only</option>
                    </select>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center justify-end gap-1.5">
                      <button type="button" onClick={() => copy(p)} title="Copy a private link (no login, 90 days)" aria-label={`Copy a private link to ${p.title}`} className={`${act} ${copied === p.id ? "!border-[#bfdccd] !bg-[#e6f2ec] !text-[#14573a]" : ""}`}>{copied === p.id ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</button>
                      <Link to={`/property/${p.slug}?edit=1`} title="Edit on the property page" aria-label={`Edit ${p.title}`} className={act}><Pencil className="h-4 w-4" /></Link>
                      <ReportPropertyButton property={p} variant="icon" className="!h-9 !w-9 !border !border-[#e0dbd0] !bg-white !shadow-none hover:!scale-100 [&_svg]:!h-4 [&_svg]:!w-4" />
                      <button type="button" onClick={() => remove(p)} disabled={busy === p.id || !isSupabaseConfigured} title="Delete" aria-label={`Delete ${p.title}`} className={`${act} hover:!border-[#a3261b] hover:!text-[#a3261b]`}><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!list.length && <p className="p-8 text-center text-[#625d54]">No property matches.</p>}
      </div>
      {list.length > n && (
        <div className="mt-6 grid justify-items-center gap-2.5">
          <p className="text-sm font-semibold text-[#625d54]">Showing {n} of {list.length} properties</p>
          <button type="button" onClick={() => setN(n + STEP)} className="min-h-[46px] rounded-full border border-[#b5ad9d] bg-[#fcfbf7] px-6 text-sm font-semibold hover:border-charcoal">Show {Math.min(STEP, list.length - n)} more</button>
        </div>
      )}
    </div>
  );
}
