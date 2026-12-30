import { Link } from "react-router-dom";
import Ic from "../v35/Ic.jsx";
import { Say, Tip } from "./bits.jsx";
import { STATES, STEPS, chf2, docsOf, isHeld, isLate, isOpen, leftText, partsOf, sayOf, stateOf } from "../../utils/bookings.js";

export const bookingUrl = (r, tab) => `/booking/${r.id}${tab ? `/${tab}` : ""}`;

export function StateTag({ r, side, now }) {
  const s = stateOf(r, now);
  return <span className={`vtag ${!isOpen(s) ? "closed" : s === "booked" ? "available" : "next"}`}>{side === "l" ? STATES[s].o : STATES[s].t}</span>;
}
export function Steps({ r, side, now }) {
  const n = STATES[stateOf(r, now)].n;
  return (
    <ol className={`bsteps ${n ? "" : "off"}`} aria-label="Booking steps">
      {STEPS[side].map((t, j) => <li key={t} className={j + 1 < n ? "done" : j + 1 === n ? "now" : ""} aria-current={j + 1 === n ? "step" : undefined}><i>{j + 1 < n ? <Ic n="check" /> : j + 1}</i><span>{t}</span></li>)}
    </ol>
  );
}
/** Property booking · contract · invoice · deposit */
export function FourParts({ r, side, now }) {
  if (!isOpen(stateOf(r, now))) return null;
  return (
    <nav className="b4" aria-label="Parts of this booking">
      {partsOf(r, side, now).map(([tab, id, t, s, v, on], j) => (
        <Link key={id} className={on} to={`${bookingUrl(r, tab)}#${id}`}><i>{on === "on" ? <Ic n="check" /> : j + 1}</i><span><b>{t}</b><small>{s}{v != null && <>, <span>{chf2(v)}</span></>}</small></span></Link>
      ))}
    </nav>
  );
}

/** What this side can do now. act(kind) opens the matching sheet. */
export function BookingActs({ r, side, now, act, busy }) {
  const s = stateOf(r, now), late = isLate(r, now), b = (kind, text, cls = "vpill") => <button key={kind} type="button" className={cls} disabled={busy} onClick={() => act(kind, r)}>{text}</button>, gold = "vbtn gold";
  if (side === "l") return ({ req: [b("reject", "Reject"), b("offer", "Accept request", gold)], ok: [b("withdraw", "Withdraw")], conf: [b("withdraw", "Withdraw")], signed: [b("sign", "Sign the contract", gold)], expired: [b("offer", "Offer again")], unavail: [b("offer", "Offer it after all")] })[s] || null;
  return ({
    req: [b("withdraw", "Withdraw request", late ? gold : "vpill")], ok: [b("decline", "Reject"), b("accept", "Accept contract", gold)],
    conf: [b("withdraw", "Withdraw"), r.contract ? b("sign", "Sign the contract", gold) : null],
  })[s] || (isOpen(s) || isHeld(s) ? null : [b("again", "Request again", gold)]);
}

/** The box with the status, the 5 steps, the sentence and the buttons. */
export function Flow({ r, side, now, act, busy, full }) {
  const s = stateOf(r, now), left = new Date(r.offer_expires_at) - now;
  return (
    <div className="bflow">
      <div className="bhead"><StateTag r={r} side={side} now={now} /><Tip text={STATES[s].tip} />{s === "ok" && <span className="bleft" role="timer">{leftText(left)}</span>}</div>
      <Steps r={r} side={side} now={now} />
      <p className="bmsg"><Say parts={sayOf(r, side, now)} /></p>
      {["ok", "conf"].includes(s) && r.conditions && <p className="bmsg"><b>Conditions: </b>{r.conditions}</p>}
      {!full && isOpen(s) && <div className="bdocs">{docsOf(r, now).map(([t, on, tab, id]) => (on ? <Link key={t} className="on" to={`${bookingUrl(r, tab)}#${id}`}><Ic n="check" />{t}</Link> : <span key={t}>{t}</span>))}</div>}
      <div className="bacts">{!full && <Link className="vpill" to={bookingUrl(r)}>Open booking</Link>}<BookingActs r={r} side={side} now={now} act={act} busy={busy} /></div>
    </div>
  );
}
