import { useCallback, useEffect, useState } from "react";
import { Link, NavLink, Navigate, useLocation, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useProperties } from "../hooks/useProperties.js";
import { useServerNow } from "../components/booking/parts.jsx";
import Ic from "../components/v35/Ic.jsx";
import { Say, Tip } from "../components/v40/bits.jsx";
import { BookingActs, Flow, FourParts, bookingUrl } from "../components/v40/BookingFlow.jsx";
import { InkName, useBookingActs } from "../components/v40/BookingSheets.jsx";
import { ContractPages, Paper, facts, stayTerms } from "../components/v40/ContractPaper.jsx";
import { useBookingPdf } from "../components/v40/BookingPdf.jsx";
import { usePhotos } from "../components/v40/PhotoViewer.jsx";
import { InfoTable } from "../components/v40/PropertyFacts.jsx";
import PropertyLocationMap from "../components/PropertyLocationMap.jsx";
import { CONTRACT_TERMS } from "../data/contractTerms.js";
import { getBooking, markInvoice } from "../services/bookings.js";
import { VENDOR, amountRows, bookingAmounts, chf2, contractDates, dayOf, EVENTS, guestsText, invoicesOf, isOpen, isTodo, moment, numberOf, sayOf, stateOf, stayOf } from "../utils/bookings.js";
import { congressKm, plural, span, townOf, walkMin, carMin, chf, longDay } from "../utils/homes.js";
import { imgUrl } from "../utils/media.js";

const TABS = [["info", "Property info"], ["", "My booking"], ["contract", "Contract"]];
const TIP = {
  rent: "The rent for the chosen nights, before taxes.", clean: "Final cleaning, once per stay.", vat: "Swiss VAT for accommodation, on the rent.",
  tax: "The Davos visitor’s tax per guest and night, paid to the town.", dep: "A security deposit, refunded after the stay if nothing is damaged.",
};
const Swiss = () => <svg className="swiss" viewBox="0 0 20 20" aria-hidden="true"><rect width="20" height="20" rx="3" fill="#d52b1e" /><path d="M8.3 4h3.4v4.3H16v3.4h-4.3V16H8.3v-4.3H4V8.3h4.3z" fill="#fff" /></svg>;
const Fact = ({ t, children }) => <div><dt>{t}</dt><dd>{children || <em>On request</em>}</dd></div>;

/** The whole price in one table, total first. */
function PriceTable({ a }) {
  if (!a) return <p className="vcount">The landlord gives the price when accepting the request.</p>;
  const row = (k, t, v) => (v ? <div key={k}><dt>{t}<Tip text={TIP[k]} /></dt><dd>{chf2(v)}</dd></div> : null);
  return (
    <>
      <dl className="prows bdt">
        <div className="ptot"><dt>Total for the rental period<small>{plural(a.n, "night")} · {plural(a.ppl, "guest")}</small></dt><dd>{chf2(a.all)}</dd></div>
        {row("rent", "Accommodation rental", a.rent)}{row("clean", "Cleaning fee", a.clean)}{row("vat", `VAT ${a.vatRate}%`, a.vat)}{row("tax", "Visitor’s tax", a.tax)}{row("dep", "Deposit, refundable", a.dep)}
      </dl>
      {a.est && <p className="pest">Estimate from the list price: the landlord confirms the price for these nights.</p>}
    </>
  );
}

const Later = ({ id, t, children }) => <section className="invs later" id={id}><h2>{t}</h2><p className="vcount">{children}</p></section>;

/** Invoice or deposit: the amount before and with VAT, the PDF, and whether it is paid. */
function PayCard({ r, v, side, pdf, run, id, t }) {
  const a = bookingAmounts(r), dep = v.kind === "DEP", [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const mark = async () => {
    if (!window.confirm(v.paid ? `Mark ${v.number} as not paid?` : `Has ${chf2(v.v)} for ${v.number} arrived in the account?`)) return;
    setBusy(true); setErr(await run(() => markInvoice(v.id, !v.paid), v.paid ? "Marked as not paid" : "Marked as paid")); setBusy(false);
  };
  return (
    <section className="invs paybox" id={id}>
      <h2>{t}<Tip text={dep ? "Refunded after the stay if nothing is damaged." : "Rent, cleaning, VAT and visitor’s tax for this stay."} /></h2>
      <div className="payr"><span className="invi"><Ic n="doc" /></span>
        <div className="paym"><small>{v.t} · {longDay(v.issued_on)}</small><b>{chf2(dep ? v.v : v.v - a.vat)}{!dep && <i> excl. VAT</i>}</b><small>{dep ? "No VAT on the deposit" : `${chf2(v.v)} incl. VAT`}</small>
          <button className="vlink" type="button" onClick={() => pdf({ r, v })} aria-label={`${v.t} ${v.number} as PDF`}><Ic n="pdf" />{v.number}</button></div>
        <div className={`payd ${v.paid ? "ok" : "no"}`}><span>{v.paid ? "Paid" : "Not paid"}</span><b>{chf2(v.v)}</b><small>{v.paid ? dayOf(v.paid_at) : `Due ${longDay(v.due_on)}`}</small></div>
      </div>
      {err && <p className="ferr" role="alert">{err}</p>}
      {side === "l" && <div className="bacts"><button type="button" className={v.paid ? "vpill" : "vbtn gold"} disabled={busy} onClick={mark}>{v.paid ? "Mark as not paid" : "Mark as paid"}</button></div>}
    </section>
  );
}

function MyBooking({ r, side, now, act, busy, pdf, run, p }) {
  const inv = invoicesOf(r), s = stateOf(r, now), a = bookingAmounts(r), names = r.contract?.guest_names || [], n = Math.max(r.guests || 1, names.length), named = names.filter(Boolean).length;
  const part = (k, id, t, text) => { const v = inv.find((x) => x.kind === k); return v ? <PayCard r={r} v={v} side={side} pdf={pdf} run={run} id={id} t={t} /> : <Later id={id} t={t}>{text}</Later>; };
  const km = p ? congressKm(p) : null, f = facts(r);
  return (
    <>
      <FourParts r={r} side={side} now={now} />
      <div className="bkcols">
        <div>
          <div id="bkTop"><Flow r={r} side={side} now={now} act={act} busy={busy} full /></div>
          {isOpen(s) && <>
            {part("INV", "bkInv", "Property invoice", "The booking invoice is issued by itself when both sides have signed.")}
            {part("DEP", "bkDep", "Property deposit", a?.dep === 0 ? "No deposit is needed for this property." : "The security deposit is a separate invoice, issued by itself when both sides have signed. It is refunded after the stay.")}
            <section className="bkbox" id="bkGst"><h2>Guest details ({n})</h2>
              {named ? <ol className="gnames">{Array.from({ length: n }, (_, i) => <li key={i}>{names[i] || <em>Name to add</em>}</li>)}</ol> : <p className="vcount">No names yet. {!r.contract ? "They can be added when the request is accepted." : side === "l" ? "The client adds them." : "Add who is staying, now or later."}</p>}
              {side === "a" && r.contract && <div className="bacts"><button type="button" className="vpill" onClick={() => act("guests", r)}>{named ? "Change names" : "Add guest names"}</button></div>}
            </section>
          </>}
        </div>
        <aside>
          <section className="bkbox"><h2>Booking details</h2><PriceTable a={a} /></section>
          <section className="bkbox"><h2>The property</h2>
            <dl className="ftab">
              <Fact t="Address">{f.address && `${f.address}, Switzerland`}</Fact>
              <Fact t="To the Congress Centre">{km != null && `${km} km, ${walkMin(km)} min walk, ${carMin(km)} min by car`}</Fact>
              <Fact t="Surface area">{p?.size}</Fact><Fact t="Bedrooms">{f.beds > 0 && f.beds}</Fact><Fact t="Bathrooms">{f.baths > 0 && f.baths}</Fact><Fact t="Maximum guests">{f.max > 0 && f.max}</Fact>
            </dl>
          </section>
          <section className="bkbox"><h2>History</h2><ol className="bklog">{[...r.log].reverse().map((e) => <li key={e.id}><b>{EVENTS[e.status] || e.text}</b><small>{moment(e.created_at)}{EVENTS[e.status] && e.text && ["offered", "unavailable"].includes(e.status) && e.text !== "Available. Offer sent" ? ` · ${e.text}` : ""}</small></li>)}</ol></section>
        </aside>
      </div>
    </>
  );
}

function Info({ r, p, isAdmin, view }) {
  const f = facts(r), a = bookingAmounts(r), pics = r.photos.length ? r.photos : p?.gallery || [], km = p ? congressKm(p) : null;
  const pic = (g, i, w) => <button key={i} type="button" onClick={() => view(i)} aria-label={`Open photo ${i + 1} of ${f.title}`}><img src={imgUrl(g, w)} alt="" loading="lazy" /></button>;
  const st = (t, v) => <div><small>{t}</small><b>{v}</b></div>;
  return (
    <>
      {pics.length > 0 && <div className="bkhero" style={{ "--n": Math.min(3, pics.length) }}>{pics.slice(0, 3).map((g, i) => pic(g, i, 800))}</div>}
      <div className="bkst" style={pics.length ? undefined : { marginTop: 0 }}>{st("Rental period", span(r.check_in, r.check_out))}{st("Bedrooms", f.beds > 0 ? f.beds : "On request")}{st("Bathrooms", f.baths > 0 ? f.baths : "On request")}{st("Price (excl. taxes)", a ? chf(a.rent) : "On request")}</div>
      <div className="bkcols">
        <div>
          <section className="bkbox"><h2>Location and details</h2>
            {p ? <PropertyLocationMap property={p} mapQuery={f.address || f.place} compact /> : <p className="vcount">This property is no longer in the catalogue.</p>}
            <dl className="floc"><div className="wide"><dt>Address</dt><dd>{f.address || f.place}, Switzerland</dd></div>
              {km != null && <><div><dt>Distance</dt><dd>{km} km</dd></div><div><dt>Walking</dt><dd>{walkMin(km)} min</dd></div><div><dt>Driving</dt><dd>{carMin(km)} min</dd></div></>}</dl>
            <p className="vcount vsmall">{km != null ? "To the Congress Centre. WEF traffic and snow can add to the times." : "The distance to the Congress Centre is given on request."}</p>
          </section>
          <section className="bkbox"><h2>About this {f.type.toLowerCase()}</h2>
            {(p?.shortDescription || p?.fullDescription) && <p className="babout">{p.fullDescription || p.shortDescription}</p>}
            {p && <div className="pills bkgo"><Link className="vpill" to={`/property/${p.slug}`}>Open property</Link><Link className="vpill" to={`/brochure/${p.slug}?download=1`}><Ic n="pdf" />Brochure</Link></div>}
          </section>
        </div>
        <aside><section className="bkbox"><h2>Property details</h2><InfoTable p={p || { bedrooms: f.beds, bathrooms: f.baths, maxGuests: f.max }} isAdmin={isAdmin} /></section><section className="bkbox"><h2>Booking details</h2><PriceTable a={a} /></section></aside>
      </div>
      {pics.length > 1 && <section className="bkpics"><h2>Photos ({pics.length})</h2><div>{pics.map((g, i) => pic(g, i, 800))}</div></section>}
    </>
  );
}

function ContractTab({ r, side, now, act, busy, pdf }) {
  const s = stateOf(r, now), c = r.contract;
  if (!isOpen(s) || s === "req" || !c) return <Later id="bkCtr" t="Property contract">{!isOpen(s) ? "This request is closed. There is no open contract." : s === "req" ? "The contract is issued as soon as the landlord accepts the request." : r.ready ? "Rebook prepares the contract for this booking." : "Contracts are not switched on yet: the admin runs supabase/schema_contracts_fix35.sql once."}</Later>;
  const done = s === "booked", a = bookingAmounts(r), f = facts(r), y = r.check_in.slice(0, 4), acts = <BookingActs r={r} side={side} now={now} act={act} busy={busy} />;
  const box = (k, t) => { const x = c[k]; return <div className={`sigb ${x ? "on" : ""}`}><div className="sigi">{x ? (x.image ? <img src={x.image} alt={`Signature of ${x.name}`} /> : <InkName name={x.name} />) : <span>Not signed yet</span>}</div><b>{t}</b><small>{x ? `${x.name} · ${x.image ? "physical" : "digital"} signature · ${moment(x.at)}` : "Signature"}</small></div>; };
  const short = (t, v) => <div key={t}><dt>{t}</dt><dd>{v}</dd></div>;
  return (
    <>
      {isTodo(r, side, now) && <div className="bkdo"><p className="bmsg"><Say parts={sayOf(r, side, now)} /></p><div className="bacts">{acts}</div></div>}
      <div className="bkcols">
        <div>
          <section className={`ctr ${done ? "frozen" : ""}`} id="bkCtr">
            <div className="ctrh"><div><p className="veyebrow">Contract {c.number}</p><h2>Property contract</h2><p className="vcount vsmall">{{ ok: "Contract to accept", conf: "Issued, waiting for the first signature", signed: "Signed by the client, the landlord signs next", booked: "Signed by both sides" }[s]}</p></div>{done && <span className="froz"><Ic n="lock" />Frozen</span>}</div>
            <Paper>{ContractPages({ r })}</Paper>
            <div className="cshort">
              <dl className="ctrf">{[["Property", f.title], ["Address", f.address], ["Stay", `${stayOf(r)}, ${plural(a.n, "night")}`], ...stayTerms(r), ["Client", c.client_name || "You"], ["Landlord", `Through ${VENDOR.name}`], ...(r.conditions ? [["Conditions", r.conditions]] : [])].map(([t, v]) => short(t, v))}</dl>
              <dl className="prows">{amountRows(a).map(([t, x, v]) => <div key={t}><dt>{t}<small>{x}</small></dt><dd>{chf2(v)}</dd></div>)}<div className="ptot"><dt>Booking total</dt><dd>{chf2(a.inv)}</dd></div>{a.dep > 0 && <div><dt>Security deposit<small>Separate invoice, refunded after the stay</small></dt><dd>{chf2(a.dep)}</dd></div>}</dl>
              <ul className="ctrn"><li>{a.dep ? "The booking and the security deposit are two separate invoices, issued when both sides have signed." : "The invoice is issued when both sides have signed. No deposit is needed for this property."}</li><li>Until the first signature either side can withdraw. After it the contract is binding.</li></ul>
              <details className="rterms"><summary>Read the general terms and conditions</summary>{CONTRACT_TERMS.map(([h, ps]) => <div key={h}><h3>{h}</h3>{ps.map((t) => <p key={t}>{t.replace(/<\/?b>/g, "").replace("{YEAR}", y)}</p>)}</div>)}</details>
            </div>
            <div className="sigs">{box("client_sign", "Client")}{box("landlord_sign", "Landlord")}</div>
            {isTodo(r, side, now) && <div className="bacts"><button type="button" className="vbtn gold" disabled={busy} onClick={() => act(s === "ok" ? "accept" : "sign", r)}>{s === "ok" ? "Accept contract" : "Sign the contract"}</button></div>}
          </section>
        </div>
        <aside>
          <section className="bkbox"><h2>Contract information</h2>
            <dl className="ftab one"><Fact t="Contract no.">{c.number}</Fact><div><dt>Client</dt><dd>{c.client_name || <em>To add</em>}</dd></div><div><dt>Email address</dt><dd>{c.client_email || <em>To add</em>}</dd></div></dl>
            <div className="bacts"><button type="button" className="vpill" onClick={() => act("client", r)}>{c.client_email ? "Change client or email" : "Add email address"}</button></div>
          </section>
          <section className="bkbox"><h2>Signed contract</h2>
            <ol className="cdates">{contractDates(r, side).map(([t, v]) => <li key={t} className={v ? "on" : ""}><span>{t}</span><b>{v ? dayOf(v) : <em>Open</em>}</b></li>)}</ol>
            <div className="cdown"><button type="button" className="vpill" onClick={() => pdf({ r, blank: true })}><Ic n="pdf" />Download contract</button><button type="button" className={done ? "vbtn gold" : "vpill"} disabled={!done} onClick={() => pdf({ r })}><Ic n="pdf" />Download signed contract</button></div>
            {!done && <p className="vcount vsmall">The signed contract is ready when both sides have signed.</p>}
          </section>
        </aside>
      </div>
    </>
  );
}

/** One booking, three tabs. The agent sees it as the client, the admin as the landlord side. */
export default function BookingPage() {
  const { id, tab = "" } = useParams(), { user, role, loading } = useAuth(), { hash } = useLocation(), side = role === "admin" ? "l" : "a", isAdmin = role === "admin";
  const { properties } = useProperties(), [r, setR] = useState(undefined), [err, setErr] = useState("");
  const load = useCallback(() => getBooking(id).then((x) => { setR(x); setErr(""); }).catch((e) => { setErr(/uuid/.test(e.message || "") ? "" : "The booking could not be loaded."); setR((o) => o || null); }), [id]);
  useEffect(() => { if (user) load(); }, [user, load]);
  const live = r && isOpen(stateOf(r));
  useEffect(() => { if (!live) return undefined; const t = setInterval(() => { if (!document.hidden) load(); }, 30000); return () => clearInterval(t); }, [live, load]);
  const now = useServerNow(r?.status === "offered"), { act, ui, busy, run } = useBookingActs({ side, reload: load }), { ask, ui: pdfUi } = useBookingPdf(), { view, ui: photoUi } = usePhotos();
  useEffect(() => { document.title = "Booking · Rebook"; return () => { document.title = "Rebook"; }; }, []);
  const shown = !!r;
  useEffect(() => { if (shown && hash) setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start", behavior: "smooth" }), 250); }, [shown, hash, tab]);

  if (loading) return <p className="p-16 text-center text-charcoal/50">Loading…</p>;
  if (!user) return <Navigate to="/agent/login" replace />;
  if (!["agent", "admin"].includes(role) || !["", "info", "contract"].includes(tab)) return <Navigate to="/" replace />;
  const back = isAdmin ? ["/admin/booking-requests", "Booking requests"] : ["/agent/bookings", "All bookings"], wrap = "v35 mx-auto w-full max-w-[1288px] px-5 md:px-6";
  if (r === undefined) return <div className={wrap}><p className="vcount py-24 text-center">Loading the booking…</p></div>;
  if (!r) return <div className={`${wrap} vpage`}><Link className="crumb" to={back[0]}><Ic n="back" />{back[1]}</Link><div className="vempty"><p>{err || "This booking is no longer here."}</p>{err ? <button type="button" className="vbtn gold" onClick={load}>Try again</button> : <Link className="vbtn gold" to={back[0]}>{back[1]}</Link>}</div></div>;

  const p = properties.find((x) => x.id === r.property_id), f = facts(r), a = bookingAmounts(r), town = p ? townOf(p) : f.place, s = stateOf(r, now), n = Math.round((new Date(r.check_out) - new Date(r.check_in)) / 864e5);
  const pics = r.photos.length ? r.photos : p?.gallery || [], open = (i) => view({ property: { ...(p || { title: f.title }), gallery: pics }, start: i }), todo = isTodo(r, side, now) && s !== "req";
  return (
    <div className={`${wrap} vpage bkp`}>
      {ui}{pdfUi}{photoUi}
      <Link className="crumb" to={back[0]}><Ic n="back" />{back[1]}</Link>
      <div className="bkh">
        {pics[0] ? <button className="bkhp" type="button" onClick={() => open(0)} aria-label={`See the photos of ${f.title}`}><img src={imgUrl(pics[0], 800)} alt="" /></button> : <span className="bkhp" />}
        <div><p className="veyebrow">Booking {numberOf(r, "B")}{isAdmin && r.agents?.name ? ` · ${r.agents.name}` : ""}</p><h1>{f.title}</h1><span className="bkloc"><Swiss />{town}, Switzerland</span>
          <p className="bkhs"><b>{stayOf(r)}</b> · <span className="nobr">{plural(n, "night")}</span> · <span className="nobr">{guestsText(r)}</span></p></div>
        {a && <div className="bktot"><small>Total, {a.dep ? "with VAT and deposit" : "VAT included"}{a.est ? ", estimate" : ""}</small><b>{chf2(a.all)}</b></div>}
      </div>
      <nav className="bkt" aria-label="This booking">{TABS.map(([k, t]) => <NavLink key={k} end to={bookingUrl(r, k)}>{isAdmin && !k ? "Booking" : t}{k === "contract" && todo && <i title="Waiting for you"><span className="sr-only">Waiting for you</span></i>}</NavLink>)}</nav>
      <div className="bktb">
        {tab === "info" ? <Info r={r} p={p} isAdmin={isAdmin} view={open} /> : tab === "contract" ? <ContractTab r={r} side={side} now={now} act={act} busy={busy} pdf={ask} /> : <MyBooking r={r} side={side} now={now} act={act} busy={busy} pdf={ask} run={run} p={p} />}
      </div>
    </div>
  );
}
