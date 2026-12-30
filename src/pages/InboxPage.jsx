import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import Ic from "../components/v35/Ic.jsx";
import { Say } from "../components/v40/bits.jsx";
import { useNotifications } from "../components/InboxButton.jsx";
import { BookingActs, bookingUrl } from "../components/v40/BookingFlow.jsx";
import { useBookingActs } from "../components/v40/BookingSheets.jsx";
import { useBookingPdf } from "../components/v40/BookingPdf.jsx";
import { facts } from "../components/v40/ContractPaper.jsx";
import { useServerNow } from "../components/booking/parts.jsx";
import { getBooking, listAllBookings } from "../services/bookings.js";
import { readAll, readOne } from "../services/notifications.js";
import { STATES, chf2, invoicesOf, isOpen, isTodo, leftText, moment, sayOf, stateOf, stayOf } from "../utils/bookings.js";
import { longDay } from "../utils/homes.js";
import { imgUrl } from "../utils/media.js";

const TABS = [["", "Messages"], ["todo", "To do"], ["contracts", "Contracts"], ["invoices", "Invoices"]];
const Pic = ({ r }) => (r?.photo ? <img src={imgUrl(r.photo, 300)} alt="" /> : <span className="inpic"><Ic n="bell" /></span>);
const None = ({ side, children }) => <div className="vempty"><p>{children}</p>{side === "a" ? <Link className="vbtn gold" to="/listings">Browse properties</Link> : <Link className="vbtn gold" to="/admin/booking-requests">Booking requests</Link>}</div>;

/** Messages, what is waiting for me, contracts and invoices (design 40). */
export default function InboxPage() {
  const { user, role, agent, loading } = useAuth(), side = role === "admin" ? "l" : "a", [q, setQ] = useSearchParams(), tab = TABS.some(([k]) => k === q.get("show")) ? q.get("show") || "" : "";
  const [rows, setRows] = useState(null), [err, setErr] = useState(""), notes = useNotifications(), agentId = role === "agent" ? agent?.id : undefined, ok = role === "admin" || !!agentId;
  const load = useCallback(() => (ok ? listAllBookings({ agentId }).then((x) => { setRows(x); setErr(""); }).catch((e) => { setRows((o) => o || []); if (!/booking_requests/.test(e.message || "")) setErr("The bookings could not be loaded."); }) : undefined), [ok, agentId]);
  useEffect(() => { load(); }, [load, notes.length]);
  const now = useServerNow((rows || []).some((r) => r.status === "offered")), { act, ui, busy } = useBookingActs({ side, reload: load }), { ask, ui: pdfUi } = useBookingPdf();
  useEffect(() => { document.title = "Inbox · Rebook"; return () => { document.title = "Rebook"; }; }, []);
  const byId = useMemo(() => Object.fromEntries((rows || []).map((r) => [r.id, r])), [rows]);

  if (loading) return <p className="p-16 text-center text-charcoal/50">Loading…</p>;
  if (!user) return <Navigate to="/agent/login" replace />;
  if (!["agent", "admin"].includes(role)) return <Navigate to="/" replace />;
  const all = rows || [], todo = all.filter((r) => isTodo(r, side, now)), con = all.filter((r) => r.contract && isOpen(stateOf(r, now)) && stateOf(r, now) !== "req"), inv = all.flatMap((r) => invoicesOf(r).map((v) => [r, v])), fresh = notes.filter((n) => !n.read_at).length;
  const count = { "": fresh, todo: todo.length, contracts: con.length, invoices: inv.length };
  // the signatures are only in the single booking, so the PDF reads it first
  const pdf = async (r, v) => { try { const x = (await getBooking(r.id)) || r; ask({ r: x, v: v && invoicesOf(x).find((y) => y.id === v.id) }); } catch { setErr("The document could not be loaded. Please try again."); } };

  /* only the newest message of a booking carries the buttons */
  const last = {}; notes.forEach((n) => { const id = n.link?.match(/^\/booking\/([\w-]+)/)?.[1]; if (id && !last[id]) last[id] = n.id; });
  const message = (n) => {
    const id = n.link?.match(/^\/booking\/([\w-]+)/)?.[1], r = byId[id], body = r && n.body?.startsWith(`${r.property_title}: `) ? n.body.slice(r.property_title.length + 2) : n.body;
    const acts = r && last[id] === n.id && isTodo(r, side, now) ? <BookingActs r={r} side={side} now={now} act={act} busy={busy} /> : null;
    return (
      <li key={n.id} className={`inm ${n.read_at ? "" : "new"}`}>
        <Link to={n.link || "/inbox"} onClick={() => !n.read_at && readOne(n.id)}><Pic r={r} /><span><b>{n.title}</b>{r && <small>{facts(r).title} · {stayOf(r)}</small>}{body && <span>{body.charAt(0).toUpperCase() + body.slice(1)}</span>}</span><time dateTime={n.created_at}>{moment(n.created_at)}</time></Link>
        {acts && <div className="bacts">{acts}</div>}
      </li>
    );
  };
  const row = (r, to, b, text, end, acts) => <li key={r.id} className="inm"><Link to={to}><Pic r={r} /><span><b>{b}</b><small>{facts(r).title} · {stayOf(r)}{side === "l" && r.agents?.name ? ` · ${r.agents.name}` : ""}</small><span>{text}</span></span>{end}</Link>{acts && <div className="bacts">{acts}</div>}</li>;
  const s = (r) => stateOf(r, now), signer = (r) => (side === "a" ? s(r) === "conf" : s(r) === "signed");
  return (
    <div className="v35 mx-auto w-full max-w-[1288px] px-5 md:px-6 vpage inp">
      {ui}{pdfUi}
      <p className="veyebrow">{side === "l" ? "Admin" : "Your account"}</p>
      <div className="vsec-head"><h1>Inbox</h1>{fresh > 0 && <button type="button" className="vpill" onClick={readAll}>Mark all as read</button>}</div>
      <div className="pills infs" role="group" aria-label="Show">{TABS.map(([k, t]) => <button key={k} type="button" className="vpill" aria-pressed={tab === k} onClick={() => setQ(k ? { show: k } : {}, { replace: true })}>{t}{count[k] > 0 && <b>{count[k]}</b>}</button>)}</div>
      {err && <p className="ferr mb-4" role="alert">{err}</p>}
      {tab === "" && (notes.length ? <ul className="inl">{notes.map(message)}</ul> : <None side={side}>{side === "a" ? "No messages yet. The landlord’s answers, contracts and invoices arrive here." : "No messages yet. Requests from clients arrive here."}</None>)}
      {tab !== "" && rows === null && <p className="vcount">Loading…</p>}
      {tab === "todo" && rows && (todo.length ? <ul className="inl">{todo.map((r) => row(r, bookingUrl(r), side === "l" ? STATES[s(r)].o : STATES[s(r)].t, <Say parts={sayOf(r, side, now)} />, s(r) === "ok" ? <time className="bleft">{leftText(new Date(r.offer_expires_at) - now)}</time> : null, <BookingActs r={r} side={side} now={now} act={act} busy={busy} />))}</ul> : <None side={side}>Nothing to do right now.</None>)}
      {tab === "contracts" && rows && (con.length ? <ul className="inl">{con.map((r) => row(r, bookingUrl(r, "contract"), `Contract ${r.contract.number}`, { ok: "To accept", conf: "To be signed by the client", signed: "Signed by the client, landlord next", booked: "Signed by both sides, frozen" }[s(r)], null,
        <><button type="button" className="vpill" onClick={() => pdf(r)}><Ic n="pdf" />PDF</button>{signer(r) && <button type="button" className="vbtn gold" disabled={busy} onClick={() => act("sign", r)}>Sign</button>}</>))}</ul> : <None side={side}>No contracts yet. They arrive here when a request is accepted.</None>)}
      {tab === "invoices" && rows && (inv.length ? <ul className="invl">{inv.map(([r, v]) => <li key={v.id}><span className="invi"><Ic n="doc" /></span><div><Link to={`${bookingUrl(r)}#${v.kind === "INV" ? "bkInv" : "bkDep"}`}><b>{v.t}</b></Link><small>{facts(r).title} · {v.number} · {v.paid ? "Paid" : `Due ${longDay(v.due_on)}`}</small></div><strong>{chf2(v.v)}</strong><button type="button" className="vpill" onClick={() => pdf(r, v)} aria-label={`${v.t} ${v.number} as PDF`}><Ic n="pdf" />PDF</button></li>)}</ul> : <None side={side}>No invoices yet. They are issued when both sides have signed.</None>)}
    </div>
  );
}
