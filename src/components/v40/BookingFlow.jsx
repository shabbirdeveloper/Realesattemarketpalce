import { Link, NavLink } from "react-router-dom";
import Ic from "../v35/Ic.jsx";
import { Say, Tip } from "./bits.jsx";
import { STATES, STEPS, chf2, docsOf, isHeld, isLate, isOpen, leftText, owedFor, partsOf, sayOf, stateOf, tabsOf } from "../../utils/bookings.js";
import { dayMon } from "../../utils/homes.js";
import { imgUrl } from "../../utils/media.js";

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
/* calendar · contract · invoice · shield */
const PART = {
  bkTop: "M5 6h14v14H5zM5 10.5h14M9 3.5V7M15 3.5V7M9.3 15l2 2 3.6-3.8", bkCtr: "M6 3h8l4 4v5M14 3v4h4M6 3v18h5M9 11h5M9 15h2.5M13.5 20.5l.6-2.7 5.2-5.2 2.1 2.1-5.2 5.2z",
  bkInv: "M5.5 3h13v18l-2.2-1.5-2.2 1.5-2.1-1.5L9.9 21l-2.2-1.5L5.5 21zM9 8h6M9 12h6", bkDep: "M12 3l7.5 3v5.5c0 4.7-3.1 7.9-7.5 9.5-4.4-1.6-7.5-4.8-7.5-9.5V6zM8.8 12l2.3 2.3 4.2-4.4",
};
/** Property booking · contract · invoice · deposit. An invoice that is issued but not paid is still open: it shows the day it is due. */
export function FourParts({ r, side, now }) {
  if (!isOpen(stateOf(r, now))) return null;
  return (
    <nav className="b4" aria-label="Parts of this booking">
      {partsOf(r, side, now).map(([tab, id, t, s, v, on]) => {
        const due = owedFor(r, id);
        return (
          <Link key={id} className={due ? "now" : on} to={`${bookingUrl(r, tab)}#${id}`}>
            <i><svg viewBox="0 0 24 24" aria-hidden="true"><path d={PART[id]} /></svg>{on === "on" && !due && <em><Ic n="check" /></em>}</i>
            <span><b><span>Property </span>{t.replace("Property ", "")}</b><small>{due ? <>Not paid, <span>due {dayMon(due.due_on)}</span></> : <>{s}{v != null && <>, <span>{chf2(v)}</span></>}</>}</small></span>
          </Link>
        );
      })}
    </nav>
  );
}
/** The signed paper: one line of ink for each signature. */
const Deed = ({ n }) => (
  <svg className="deed" viewBox="0 0 68 68"><rect x="14" y="7" width="40" height="54" rx="4" fill="#fff" stroke="#d8d0bf" /><path className="ln" d="M21 16h15M21 23h26M21 29h26M21 35h19" />
    <path className={n > 0 ? "ink" : "no"} d="M20 50c2-6 4-6 4-2s2 3 3 0 2-1 4 1" /><path className={n > 1 ? "ink" : "no"} d="M37 50c2-6 4-6 4-2s2 3 3 0 2-1 4 1" /><path className="ln" d="M20 54h11M37 54h11" /></svg>
);
/** The three pages of a booking as picture tabs: a photo, the arrival day and the paper, each with what matters now. */
export function BookingTabs({ r, side, now, photo, rooms, photos, todo }) {
  const say = tabsOf(r, side, now, { rooms, photos }), [day, month] = dayMon(r.check_in).split(" "), n = (r.contract?.client_signed_at ? 1 : 0) + (r.contract?.final_at ? 1 : 0);
  const tab = (k, name, pic, [long, short], dot) => (
    <NavLink key={k} end to={bookingUrl(r, k)}>
      <span className="bpic" aria-hidden="true">{pic}</span><span className="btx"><b>{name}</b><small className="lg">{long}</small><small className="sm">{short}</small></span>
      {dot && <i title="Waiting for you"><span className="sr-only">Waiting for you</span></i>}
    </NavLink>
  );
  return (
    <nav className="bkt" aria-label="This booking">
      {tab("info", "Property info", photo && <img src={imgUrl(photo, 300)} alt="" />, say.info)}
      {tab("", side === "l" ? "Booking" : "My booking", <span className="leaf"><u>{month}</u><s>{day}</s></span>, say.booking)}
      {tab("contract", "Contract", <Deed n={n} />, say.contract, todo)}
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
