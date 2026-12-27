import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Sheet from "./Sheet.jsx";
import Ic from "./Ic.jsx";
import DelegationIcon from "../DelegationIcon.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useProperties } from "../../hooks/useProperties.js";
import { useFullAccess } from "../AgentLock.jsx";
import { isSupabaseConfigured } from "../../lib/supabase.js";
import { createDelegation, addItem, listGroups, sendProposal, takenProperties } from "../../services/booking.js";
import { imgUrl } from "../../utils/media.js";
import { askRead, askEmpty } from "../../utils/clientRequest.js";
import { EMPTY, bedroomsNeeded, bedsOf, checkAnswer, checkDates, isEstimate, makePlans, others, sleeps } from "../../utils/planner.js";
import { TOWNS, WEEK, chf, plural, rentOf, span, today, townOf, nightsOf, priceParts, VAT, DEPOSIT } from "../../utils/homes.js";

/* Smart Finder (client, 26 Dec): a guided accommodation planner that asks one question after the other.
   Answers are tapped or typed; every earlier answer can be changed. Works without any AI service. */

const KEY = (uid) => `rb_planner_v1_${uid || "x"}`;
const load = (uid) => { try { const v = JSON.parse(localStorage.getItem(KEY(uid)) || "null"); return v && v.a && typeof v.a === "object" ? { a: { ...EMPTY, ...v.a }, done: Array.isArray(v.done) ? v.done : [] } : null; } catch { return null; } };
const store = (uid, v) => { try { v ? localStorage.setItem(KEY(uid), JSON.stringify(v)) : localStorage.removeItem(KEY(uid)); } catch { /* storage blocked */ } };

const PLACES = [["", "Anywhere"], ["walk10", "Up to 10 min walk to Congress"], ["walk20", "Up to 20 min walk"], ...TOWNS.slice(0, 3).map((t) => [t, t]), ["Klosters", "Klosters"]];
/* key, question, quick answers, how the answer reads, placeholder for an own answer */
const STEPS = [
  { k: "delegates", q: () => "How many delegates need accommodation?", opts: () => [6, 10, 12, 20], say: (a) => plural(a.delegates, "delegate"), own: "Another number" },
  { k: "homes", q: () => "How many apartments do you need?", opts: (a) => [["best", "Find the best fit"], ...[1, 2, 3, 4, 6].filter((n) => n <= a.delegates)], say: (a) => (a.homes ? plural(a.homes, "apartment") : "Find the best fit"), own: "Another number" },
  { k: "vip", q: () => "How many of them are VIP delegates?", opts: (a) => [0, 1, 2, 4].filter((n) => n <= a.delegates), say: (a) => (a.vip ? plural(a.vip, "VIP delegate") : "No VIPs"), own: "Another number" },
  { k: "exec", q: () => "And how many middle-level executives?", opts: (a) => [0, 2, 4, 6].filter((n) => n <= a.delegates - (a.vip || 0)), say: (a) => (a.exec ? plural(a.exec, "executive") : "No executives"), own: "Another number" },
  { k: "dates", q: () => "What are the check-in and check-out dates?", opts: () => [["week", `WEF week, ${span(WEEK.from, WEEK.to)}`], ["meeting", `Meeting days, ${span("2027-01-18", "2027-01-23")}`]], say: (a) => span(a.from, a.to), dates: true },
  { k: "budget", q: () => "What is the budget for the rent, for everybody together?", opts: () => [["none", "No limit"], 50000, 100000, 200000], say: (a) => (a.budget ? `Up to ${chf(a.budget)}` : "No limit"), own: "CHF, for example 80000" },
  { k: "place", q: () => "Where should they stay?", opts: () => PLACES, say: (a) => a.town || (a.walk ? `Up to ${a.walk} min walk to Congress` : "Anywhere") },
];
const has = { delegates: (a) => a.delegates > 0, homes: () => false, vip: () => false, exec: () => false, dates: (a) => !!(a.from && a.to), budget: (a) => a.budget > 0, place: (a) => !!(a.town || a.walk) };

/** From a pasted client message: fill in what is in it, ask only the rest. */
function fromMessage(text) {
  const r = askRead(text);
  if (askEmpty(r)) return null;
  const a = { ...EMPTY, delegates: r.guests || (r.beds ? r.beds * 2 : null), from: r.from && r.to ? r.from : null, to: r.from && r.to ? r.to : null, budget: r.budget || null, town: r.town || null, walk: r.walk || 0, wish: r.wish, other: r.other, notes: r.notes, who: r.who, mail: r.mail, tel: r.tel, country: r.country };
  return { a, done: STEPS.map((s) => s.k).filter((k) => has[k](a)) };
}

export default function SmartFinder({ onClose, onSend, initial = "" }) {
  const { user, role, agent } = useAuth();
  const { full } = useFullAccess();
  const { properties, loading } = useProperties();
  const toast = useToast();
  const navigate = useNavigate();
  const uid = user?.id;
  const [st, setSt] = useState(() => (initial.trim() && fromMessage(initial)) || load(uid) || { a: { ...EMPTY }, done: [] });
  const { a, done } = st;
  const [own, setOwn] = useState("");
  const [err, setErr] = useState("");
  const [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [paste, setPaste] = useState(null); // null = closed, text = open
  const [busyIds, setBusyIds] = useState(null); // Set of taken homes · null = not known
  const [checking, setChecking] = useState(false);
  const [tab, setTab] = useState(0);
  const [out, setOut] = useState([]); // homes taken out of the plan
  const [name, setName] = useState("");
  const [submit, setSubmit] = useState(true);
  const [saving, setSaving] = useState(false);
  const end = useRef(null), res = useRef(null);
  const step = STEPS.find((s) => !done.includes(s.k)) || null;

  useEffect(() => { store(uid, done.length ? st : null); }, [st, uid, done.length]);
  useEffect(() => { setOwn(""); setErr(""); setTimeout(() => end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 60); }, [step?.k]);
  useEffect(() => { setName(a.who || (a.country ? `${a.country} delegation` : "")); }, [a.who, a.country]);

  // the booking calendar for these dates (only homes with bookable units are in it)
  useEffect(() => {
    if (step || !a.from || !isSupabaseConfigured) return;
    let on = true;
    setChecking(true); setBusyIds(null);
    takenProperties(a.from, a.to).then((s) => on && setBusyIds(s)).catch((e) => console.error("[planner]", e.message || e)).finally(() => on && setChecking(false));
    return () => { on = false; };
  }, [step, a.from, a.to]);

  const plan = useMemo(() => (step || checking || (loading && !properties.length) ? null : makePlans(properties, a, { busy: busyIds, showPrices: full })), [step, checking, loading, properties, a, busyIds, full]);
  useEffect(() => { setTab(0); setOut([]); if (plan) setTimeout(() => res.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 120); }, [plan]);

  const put = (k, patch) => { setErr(""); setSt((s) => ({ a: { ...s.a, ...patch }, done: [...s.done.filter((x) => x !== k), k] })); };
  const answer = (k, v) => {
    if (k === "homes" && v === "best") return put(k, { homes: null });
    if (k === "budget" && v === "none") return put(k, { budget: null });
    if (k === "dates") return put(k, v === "week" ? { from: WEEK.from, to: WEEK.to } : { from: "2027-01-18", to: "2027-01-23" });
    if (k === "place") return put(k, v.startsWith("walk") ? { town: null, walk: Number(v.slice(4)) } : { town: v || null, walk: 0 });
    const n = String(v).replace(/[’',.\s]/g, "");
    const bad = n === "" ? "Please type a number." : checkAnswer(k, n, a);
    if (bad) return setErr(bad);
    put(k, { [k]: Number(n) });
  };
  /** change an answer: this question is asked again; later answers stay when they still fit */
  const redo = (k) => setSt((s) => {
    const keep = s.done.filter((x) => x !== k);
    return { a: s.a, done: k === "delegates" ? keep.filter((x) => !["homes", "vip", "exec"].includes(x)) : k === "vip" ? keep.filter((x) => x !== "exec") : keep };
  });
  const restart = () => { setSt({ a: { ...EMPTY }, done: [] }); setPaste(null); setFrom(""); setTo(""); };
  const readMessage = () => {
    const r = fromMessage(paste || "");
    if (!r) return setErr("Nothing to plan with was found in this text. Please answer the questions.");
    setPaste(null); setErr(""); setSt(r);
  };

  const cur = plan?.plans[Math.min(tab, plan.plans.length - 1)];
  const homes = cur ? cur.homes.filter((h) => !out.includes(h.p.id)) : [];
  const f = a.from ? nightsOf(a.from, a.to) / 7 : 1;
  const sum = homes.reduce((s, h) => s + (full && rentOf(h.p) ? rentOf(h.p) * f : 0), 0), onReq = homes.filter((h) => !rentOf(h.p)).length;
  const total = homes.reduce((s, h) => s + (full && priceParts(h.p) ? priceParts(h.p).total * f : 0), 0);
  const isAgent = role === "agent" && !!agent?.id;

  /** Agent: a delegation with these homes (the proposal), sent to the admin when wanted. No booking is made. */
  const createProposal = async () => {
    if (!name.trim()) { setErr("Please give the proposal a name, for example the client."); document.getElementById("sfName")?.focus(); return; }
    setSaving(true); setErr("");
    try {
      const d = await createDelegation({
        agent_id: agent.id, name: name.trim().slice(0, 120), client_name: a.who || name.trim().slice(0, 120), client_contact: a.mail || a.tel || null, country: a.country || null,
        arrival: a.from, departure: a.to, total_guests: a.delegates, rooms_required: bedroomsNeeded(a), preferred_location: a.town, accommodation_preference: "anywhere",
        requirements: [`${a.vip || 0} VIP, ${a.exec || 0} executives, ${others(a)} others`, a.budget ? `Budget ${chf(a.budget)}` : "", a.walk ? `Up to ${a.walk} min walk to Congress` : "", a.wish.length ? `Wishes: ${a.wish.join(", ")}` : "", a.other.length ? `Also asked for: ${a.other.join(", ")}` : ""].filter(Boolean).join("\n"),
      });
      const missed = [];
      for (const h of homes) {
        try {
          const g = await listGroups(h.p.id).catch(() => []);
          await addItem({ delegation_id: d.id, property_id: h.p.id, group_id: g?.[0]?.id || null, units: 1, check_in: a.from, check_out: a.to, guests: h.people.vip + h.people.exec + h.people.other || null });
        } catch (e) { console.error("[planner]", e.message || e); missed.push(h.p.title); }
      }
      if (missed.length === homes.length) throw new Error("The homes could not be added.");
      if (submit && !missed.length) await sendProposal(d.id);
      window.dispatchEvent(new Event("basket-changed"));
      store(uid, null);
      if (missed.length) toast.error(`Not added: ${missed.join(", ")}. Please check the proposal before you submit it.`);
      else toast.success(submit ? "Proposal created and sent to Rebook for approval" : "Proposal created");
      onClose();
      navigate(`/agent/delegations/${d.id}`);
    } catch (e) { setErr(e.message || "Could not create the proposal."); }
    setSaving(false);
  };
  const sendOffer = () => onSend(homes.map((h) => h.p.id), { who: a.who, mail: a.mail, tel: a.tel, guests: a.delegates, country: a.country, from: a.from, to: a.to });

  const people = (x) => [x.vip && `${x.vip} VIP`, x.exec && plural(x.exec, "executive"), x.other && plural(x.other, "delegate")].filter(Boolean).join(", ");

  return (
    <Sheet title="Smart Finder" onClose={onClose} className="asksheet sfsheet">
      <div className="sfchat" aria-live="polite">
        <p className="sfbot">Hello{agent?.name ? ` ${agent.name.split(" ")[0]}` : ""}. I plan the accommodation for a delegation: a few questions, then you see the homes that fit together.</p>
        {done.length === 0 && (paste === null ? (
          <button type="button" className="sflink" onClick={() => setPaste("")}><Ic n="paste" />Or paste the client’s WhatsApp or email</button>
        ) : (
          <div className="sfpaste">
            <label className="sr" htmlFor="sfPaste">The client’s message</label>
            <textarea id="sfPaste" rows={6} maxLength={6000} autoFocus placeholder="Paste the message here" value={paste} onChange={(e) => { setPaste(e.target.value); setErr(""); }} />
            <div><button type="button" className="vpill" onClick={() => { setPaste(null); setErr(""); }}>Back</button><button type="button" className="vbtn gold" disabled={!paste.trim()} onClick={readMessage}>Read the message</button></div>
            <small>The message is read on your device and is not stored.</small>
          </div>
        ))}
        {STEPS.filter((s) => done.includes(s.k)).map((s) => (
          <div key={s.k} className="sfpair">
            <p className="sfbot">{s.q(a)}</p>
            <button type="button" className="sfme" onClick={() => redo(s.k)} title="Change this answer">{s.say(a)}<Ic n="pen" /></button>
          </div>
        ))}
        {!step && (a.notes.length > 0 || a.other.length > 0) && <p className="sfbot">{a.notes.join(" ")}{a.other.length > 0 && <> Also mentioned in the message: <b>{a.other.join(", ")}</b>. Please ask the owner.</>}</p>}

        {step && paste === null && (
          <div className="sfpair">
            <p className="sfbot">{step.q(a)}</p>
            <div className="sfopts">
              {step.opts(a).map((o) => { const [v, t] = Array.isArray(o) ? o : [o, step.k === "budget" ? `Up to ${chf(o)}` : String(o)]; return <button key={String(v)} type="button" onClick={() => answer(step.k, v)}>{t}</button>; })}
            </div>
            {step.own && (
              <form className="sfown" onSubmit={(e) => { e.preventDefault(); answer(step.k, own); }}>
                <input inputMode="numeric" maxLength={12} aria-label={step.own} placeholder={step.own} value={own} onChange={(e) => { setOwn(e.target.value); setErr(""); }} />
                <button type="submit" className="vbtn gold" aria-label="Answer"><Ic n="send" /></button>
              </form>
            )}
            {step.dates && (
              <form className="sfown" onSubmit={(e) => { e.preventDefault(); const bad = checkDates(from, to, today()); if (bad) setErr(bad); else put("dates", { from, to }); }}>
                <input type="date" aria-label="Check-in" min={today()} value={from} onChange={(e) => { setFrom(e.target.value); setErr(""); }} />
                <input type="date" aria-label="Check-out" min={from || today()} value={to} onChange={(e) => { setTo(e.target.value); setErr(""); }} />
                <button type="submit" className="vbtn gold" aria-label="Use these dates"><Ic n="send" /></button>
              </form>
            )}
          </div>
        )}
        {err && (step || paste !== null) && <p className="err" role="alert">{err}</p>}
        <span ref={end} />
      </div>

      <span ref={res} />
      {!step && !plan && <p className="sfbot">Checking the calendar…</p>}
      {plan && (
        <>
          <p className="sfbot">You need <b>{plural(plan.need, "bedroom")}</b>: every VIP and executive has an own room, the others share, two in a room.</p>
          {!cur ? <div className="askhint">{plan.reason}</div> : (
            <>
              {plan.plans.length > 1 && (
                <div className="seg2 sftabs" role="group" aria-label="Plans" style={{ gridTemplateColumns: `repeat(${plan.plans.length}, minmax(0, 1fr))` }}>
                  {plan.plans.map((p, i) => <button key={p.key} type="button" aria-pressed={cur === p} onClick={() => { setTab(i); setOut([]); }}>{p.title}</button>)}
                </div>
              )}
              <ul className="askls">
                {cur.homes.map((h) => {
                  const p = h.p, off = out.includes(p.id), rent = full ? rentOf(p) : null;
                  return (
                    <li key={p.id} className={`askrow ${off ? "" : "on"}`}>
                      <label>
                        <input type="checkbox" checked={!off} onChange={() => setOut(off ? out.filter((x) => x !== p.id) : [...out, p.id])} aria-label={`Use ${p.title}`} /><span className="asktick" aria-hidden="true"><Ic n="tick" /></span>
                        {p.gallery?.[0] ? <img src={imgUrl(p.gallery[0], 300)} alt="" /> : <i className="sugnoimg !h-[54px]" />}
                        <span className="askt"><b>{p.title}</b><small>{townOf(p)} · {plural(bedsOf(p), "bedroom")} · sleeps {sleeps(p)}{p.vendorCode ? ` · ${p.vendorCode}` : ""}</small>{full && <small>{rent ? <strong>{chf(rent * f)}</strong> : "Price on request"}</small>}</span>
                      </label>
                      <Link className="askview" to={`/property/${p.slug}`} target="_blank" aria-label={`Open ${p.title} in a new tab`}><Ic n="next" /></Link>
                      <p className="askc">{people(h.people) && <em className="phm near">For {people(h.people)}</em>}
                        {[...h.check.miss, ...h.check.open.filter((c) => c.t !== "Dates to confirm"), ...h.check.c.filter((c) => c.ok)].map((c) => <span key={c.t} className={c.ok ? "yes" : c.ok === false ? "no" : "tba"}>{c.ok ? <Ic n="check" /> : c.ok === false ? <Ic n="close" /> : <i aria-hidden="true">?</i>}{c.t}</span>)}</p>
                    </li>
                  );
                })}
              </ul>
              <dl className="sfsum">
                <div><dt>Homes</dt><dd>{homes.length}, {plural(homes.reduce((s, h) => s + bedsOf(h.p), 0), "bedroom")}, sleeps {homes.reduce((s, h) => s + sleeps(h.p), 0)}</dd></div>
                {full && <div><dt>Rent {span(a.from, a.to)}</dt><dd>{sum ? chf(sum) : "On request"}{sum && onReq ? ` + ${onReq} on request` : ""}</dd></div>}
                {full && sum > 0 && <div><dt>With VAT {VAT}% and refundable deposit {DEPOSIT}%</dt><dd>{chf(total)}</dd></div>}
                {full && a.budget && sum > 0 && <div className={sum > a.budget ? "over" : ""}><dt>Budget {chf(a.budget)}</dt><dd>{sum > a.budget ? `${chf(sum - a.budget)} over` : `${chf(a.budget - sum)} left`}</dd></div>}
              </dl>
              <p className="pksm">{isEstimate(a) ? "Prices are an estimate, worked out from the price of the WEF week. " : ""}The final availability and price are confirmed by the vendor with the booking request.</p>
              {homes.reduce((s, h) => s + bedsOf(h.p), 0) < plan.need && <p className="err" role="alert">These homes have fewer bedrooms than needed.</p>}
              {isAgent && (
                <div className="vform !mt-4">
                  <label htmlFor="sfName">Name of the proposal</label>
                  <input id="sfName" maxLength={120} autoComplete="off" placeholder="Client or delegation" value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} />
                  <label className="!flex items-center gap-2.5 !font-semibold"><input type="checkbox" className="!h-5 !w-5 accent-[#1a1a1a]" checked={submit} onChange={(e) => setSubmit(e.target.checked)} />Send it to Rebook for approval now</label>
                </div>
              )}
              {err && <p className="err" role="alert">{err}</p>}
            </>
          )}
        </>
      )}
      <div className="askfoot">
        <button type="button" className="vtext" onClick={restart} disabled={!done.length}>Start again</button>
        {cur && (
          <div className="sfacts">
            <button type="button" className="vpill" disabled={!homes.length} onClick={sendOffer}><Ic n="send" />Send offer</button>
            {isAgent && <button type="button" className="vbtn gold" disabled={!homes.length || saving} onClick={createProposal}><DelegationIcon className="!h-5 !w-5" />{saving ? "Creating…" : "Create proposal"}</button>}
          </div>
        )}
      </div>
    </Sheet>
  );
}
