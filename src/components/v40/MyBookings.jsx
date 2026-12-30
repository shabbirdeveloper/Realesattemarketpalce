import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AddToDelegationButton from "../AddToDelegationButton.jsx";
import DelegationIcon from "../DelegationIcon.jsx";
import { usePdfFormat } from "../PdfFormatPicker.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import Ic from "../v35/Ic.jsx";
import PropertyCard from "../PropertyCard.jsx";
import { Tip } from "./bits.jsx";
import { Flow, StateTag, bookingUrl } from "./BookingFlow.jsx";
import { useBookingActs } from "./BookingSheets.jsx";
import { facts } from "./ContractPaper.jsx";
import { useServerNow } from "../booking/parts.jsx";
import { useProperties } from "../../hooks/useProperties.js";
import { reloadMyBookings } from "../../hooks/useMyBookings.js";
import { listAllBookings } from "../../services/bookings.js";
import { notSetUp } from "../../utils/requests.js";
import { guestsText, isOpen, partsOf, stateOf, stayOf } from "../../utils/bookings.js";
import { nightsOf, plural } from "../../utils/homes.js";
import { imgUrl } from "../../utils/media.js";

const RANK = { ok: 0, conf: 0, req: 1, signed: 1, booked: 2 };

/** Delegation, brochure and link of the property, as in the design under every booking. */
function Acts({ p }) {
  const [pick, picker] = usePdfFormat(), go = useNavigate(), toast = useToast();
  const pdf = async () => { const f = await pick(p.title); if (f) go(`/brochure/${p.slug}?download=1&format=${f}`); };
  const share = async () => { const url = `${window.location.origin}/property/${p.slug}`; try { if (navigator.share) await navigator.share({ title: p.title, url }); else { await navigator.clipboard.writeText(url); toast?.success?.("Link copied"); } } catch { /* cancelled */ } };
  return (
    <div className="bkacts">{picker}
      <AddToDelegationButton property={p} variant="custom" label={`Add to a delegation: ${p.title}`} className="vpill"><DelegationIcon className="h-[18px] w-[18px]" />+ Delegation</AddToDelegationButton>
      <button type="button" className="vpill" onClick={pdf}><Ic n="doc" />PDF</button>
      <button type="button" className="vpill" onClick={share}><Ic n="share" />Share</button>
      <Link className="vpill" to={`/property/${p.slug}`}><Ic n="go" />Open property</Link>
    </div>
  );
}

/** The bookings page of an agent (design 40): one line per booking, then every booking with its steps. */
export default function MyBookings({ agentId, children }) {
  const [rows, setRows] = useState(null), [err, setErr] = useState(""), [all, setAll] = useState(false), { properties } = useProperties();
  const load = useCallback(() => (agentId ? listAllBookings({ agentId }).then((x) => { setRows(x); setErr(""); reloadMyBookings(agentId); }).catch((e) => { setRows((o) => o || []); if (!notSetUp(e)) setErr("Your bookings could not be loaded."); }) : undefined), [agentId]);
  useEffect(() => { load(); }, [load]);
  const now = useServerNow((rows || []).some((r) => r.status === "offered")), live = (rows || []).some((r) => isOpen(stateOf(r))), { act, ui, busy } = useBookingActs({ side: "a", reload: load });
  useEffect(() => { if (!live) return undefined; const t = setInterval(() => { if (!document.hidden) load(); }, 30000); return () => clearInterval(t); }, [live, load]);

  const st = (r) => stateOf(r, now), sorted = [...(rows || [])].sort((a, b) => (RANK[st(a)] ?? 9) - (RANK[st(b)] ?? 9)), open = sorted.filter((r) => isOpen(st(r))), shown = all ? sorted : open, closed = sorted.length - open.length;
  return (
    <div className="v35 mx-auto w-full max-w-[1288px] px-5 md:px-6 vpage">
      {ui}
      <p className="veyebrow">Your account</p>
      <div className="vsec-head"><h1>Bookings<Tip text="Your request, the landlord’s answer, your answer to the contract before the deadline, both signatures, booked." /></h1></div>
      {err && <p className="ferr mb-4" role="alert">{err} <button type="button" className="vtext" onClick={load}>Try again</button></p>}
      {rows === null ? <p className="vcount">Loading your bookings…</p> : (
        <>
          {sorted.length > 0 && (
            <section className="bkov" aria-label="Overview">
              <h2>Current requests: {open.length}</h2>
              <ul>{shown.map((r) => (
                <li key={r.id}>
                  <Link className="ovn" to={bookingUrl(r)}>{r.photo ? <img src={imgUrl(r.photo, 300)} alt="" /> : <span className="inpic" />}<span><b>{facts(r).title}</b><small>{stayOf(r)}{r.delegations?.name ? ` · ${r.delegations.name}` : ""}</small></span></Link>
                  <span className="ovp">{isOpen(st(r)) && partsOf(r, "a", now).map(([tab, id, t, s, , on]) => <Link key={id} className={on} to={`${bookingUrl(r, tab)}#${id}`} title={`${t}: ${s}`}>{on === "on" ? <Ic n="check" /> : <i />}{t.slice(9).replace(/^./, (c) => c.toUpperCase())}</Link>)}</span>
                  <StateTag r={r} side="a" now={now} />
                </li>
              ))}</ul>
              {closed > 0 && <button type="button" className="vtext" onClick={() => setAll(!all)}>{all ? "Hide closed requests" : `Show ${closed} closed request${closed === 1 ? "" : "s"}`}</button>}
            </section>
          )}
          <div className="bks">{shown.map((r) => {
            const p = properties.find((x) => x.id === r.property_id);
            return (
              <article key={r.id} className="bk">
                {p ? <><PropertyCard property={p} variant="list" plain stay={stayOf(r)} /><Acts p={p} /></> : <Link className="ovn" to={bookingUrl(r)}>{r.photo && <img src={imgUrl(r.photo, 300)} alt="" />}<span><b>{facts(r).title}</b><small>{facts(r).address}</small></span></Link>}
                <p className="bkg bkmeta">{guestsText(r)} · {plural(nightsOf(r.check_in, r.check_out), "night")}{r.delegations?.name ? ` · ${r.delegations.name}` : ""} · {r.reference}</p>
                <Flow r={r} side="a" now={now} act={act} busy={busy} />
              </article>
            );
          })}</div>
          {!sorted.length && !children && <div className="vempty"><p>No bookings yet. They appear here after you send a request.</p><Link className="vbtn gold" to="/listings">Browse properties</Link></div>}
        </>
      )}
      {children}
    </div>
  );
}
