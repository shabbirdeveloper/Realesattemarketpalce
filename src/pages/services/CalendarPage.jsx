import { useState } from "react";
import { ServicePage, Top, AskBar } from "../../components/v35/ServiceParts.jsx";
import { useEnquire } from "../../components/v35/Enquire.jsx";
import Ic from "../../components/v35/Ic.jsx";
import { EVENTS, EVDAYS, ACCESS } from "../../data/services.js";
import { nightsOf } from "../../utils/homes.js";

const KEY = "rb_agenda_v1"; // "My plan" is personal and kept in this browser
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
const day = (iso, o) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { ...o, timeZone: "UTC" });
const onDay = (d) => EVENTS.filter((e) => e.from <= d && e.to >= d);

export default function CalendarPage() {
  const { enquire, ui } = useEnquire();
  const [d, setD] = useState("2027-01-18");
  const [x, setX] = useState("");
  const [mine, setMine] = useState(false);
  const [plan, setPlan] = useState(read);
  const toggle = (id) => {
    const n = plan.includes(id) ? plan.filter((i) => i !== id) : [...plan, id];
    setPlan(n);
    try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* storage blocked */ }
  };
  const ok = (e) => (!x || e.x === x) && (!mine || plan.includes(e.id));
  const l = onDay(d).filter(ok), first = l.filter((e) => e.from === d), rest = l.filter((e) => e.from !== d);
  const row = (e) => {
    const n = nightsOf(e.from, e.to) + 1, k = nightsOf(e.from, d) + 1, on = plan.includes(e.id);
    return (
      <li key={e.id} className="ev">
        <div><b>{e.t}</b><span>{[e.h !== e.t ? e.h : "", e.p || "Place given by the host"].filter(Boolean).join(" · ")}</span><small>{n > 1 ? (k === 1 ? `Runs ${n} days` : `Day ${k} of ${n}`) : "One day"}</small></div>
        <span className={`evx x-${e.x.toLowerCase()}`}>{e.x}</span>
        <button type="button" className="vpill evadd" aria-pressed={on} onClick={() => toggle(e.id)}>{on && <Ic n="check" />}{on ? "In my plan" : "Add to my plan"}</button>
      </li>
    );
  };
  return (
    <ServicePage title="Calendar">
      <Top eye="16 to 23 January 2027" h="What’s on in Davos" p="Publicly announced events, day by day. Hosts decide on access and may change times and places, so please check with the host." />
      <div className="evdays" role="group" aria-label="Day">
        {EVDAYS.map((k) => <button key={k} type="button" aria-pressed={k === d} onClick={() => setD(k)}><small>{day(k, { weekday: "short" })}</small><b>{Number(k.slice(8))}</b><span>{onDay(k).filter(ok).length || "–"}</span></button>)}
      </div>
      <div className="gnav" role="group" aria-label="Access">
        {["", ...Object.keys(ACCESS)].map((k) => <button key={k} type="button" className="vpill" aria-pressed={x === k} onClick={() => setX(k)}>{k || "All"}</button>)}
        <button type="button" className="vpill" aria-pressed={mine} onClick={() => setMine(!mine)}>My plan <i>{plan.length}</i></button>
      </div>
      <h2 className="svh">{day(d, { weekday: "long", day: "numeric", month: "long" })}</h2>
      {first.length > 0 && <ul className="evl">{first.map(row)}</ul>}
      {rest.length > 0 && <><h3 className="evsub">Continues from earlier days</h3><ul className="evl">{rest.map(row)}</ul></>}
      {!l.length && <div className="vempty"><p>{mine ? "Nothing in your plan on this day yet." : "No announced event matches on this day."}</p></div>}
      <p className="vcount evkey">{Object.entries(ACCESS).map(([k, t]) => <span key={k}><b>{k}</b> {t.toLowerCase()}</span>)}</p>
      <AskBar t="Want to be in the right room?" p="We suggest events that fit your goals and help with registrations." onAsk={enquire} />
      {ui}
    </ServicePage>
  );
}
