import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useProperties, refreshPropertyStages } from "../../hooks/useProperties.js";
import { useFullAccess } from "../../components/AgentLock.jsx";
import Ic from "../../components/v35/Ic.jsx";
import Sheet from "../../components/v35/Sheet.jsx";
import SwapSheet, { roomsOf } from "../../components/v40/SwapSheet.jsx";
import { usePhotos } from "../../components/v40/PhotoViewer.jsx";
import { Flag } from "../../components/v40/Flag.jsx";
import { addItem, createDelegation, groupAvailability, listDelegations, listGroups, takenProperties, updateDelegation } from "../../services/booking.js";
import { EXAMPLES, SIZE, needAny, needPlan, needRead, needSay, newNeed, swapList, walkOf } from "../../utils/planNeed.js";
import { askRent } from "../../utils/clientRequest.js";
import { WEEK, chf, n0, plural, span, today } from "../../utils/homes.js";
import { imgUrl } from "../../utils/media.js";

const WALKS = [0, 5, 10, 15, 20, 30];

function DatesSheet({ r, onSave, onClose }) {
  const [a, setA] = useState(r.from), [b, setB] = useState(r.to), bad = !a || !b || b <= a || a < today();
  return (
    <Sheet title="Stay" onClose={onClose}>
      <form className="vform" onSubmit={(e) => { e.preventDefault(); if (!bad) onSave(a, b); }}>
        <div className="dtwo"><div><label htmlFor="nA">Check-in</label><input id="nA" type="date" min={today()} value={a} onChange={(e) => setA(e.target.value)} /></div><div><label htmlFor="nB">Check-out</label><input id="nB" type="date" min={a || today()} value={b} onChange={(e) => setB(e.target.value)} /></div></div>
        {bad && <p className="ferr" role="alert">The check-out must be after the check-in, and both in the future.</p>}
        <button className="vbtn gold wide" disabled={bad}>Save</button>
        <button type="button" className="vbtn soft wide" onClick={() => onSave(WEEK.from, WEEK.to)}>WEF week, {span(WEEK.from, WEEK.to)}</button>
      </form>
    </Sheet>
  );
}

/** Write what the delegation needs, get a calculated proposal, and put it into a delegation (design 40). */
export default function PlannerPage() {
  const { agent } = useAuth(), { full } = useFullAccess(), toast = useToast(), nav = useNavigate(), [q] = useSearchParams(), { properties, loading } = useProperties(), { view, ui: photoUi } = usePhotos();
  const [r, setR] = useState(newNeed), [log, setLog] = useState([]), [swap, setSwap] = useState({}), [drop, setDrop] = useState([]), [text, setText] = useState(""), [dels, setDels] = useState([]), [taken, setTaken] = useState([]), [sheet, setSheet] = useState(null), [busy, setBusy] = useState(false), [name, setName] = useState(""), [err, setErr] = useState("");
  const chat = useRef(null), out = useRef(null), first = useRef(true), did = q.get("for") || "", d = dels.find((x) => x.id === did);

  useEffect(() => { document.title = "Delegation planner · Rebook"; return () => { document.title = "Rebook"; }; }, []);
  useEffect(() => { if (agent?.id) listDelegations(agent.id).then(setDels).catch(() => {}); }, [agent?.id]);
  useEffect(() => { if (!d || !first.current) return; first.current = false; setR((x) => ({ ...x, from: d.arrival || x.from, to: d.departure || x.to, guests: x.guests || d.total_guests || 0 })); }, [d]);
  // homes that are booked on these dates in the calendar
  useEffect(() => { let off = false; takenProperties(r.from, r.to).then((x) => { if (!off) setTaken([...(x || [])]); }).catch(() => { if (!off) setTaken([]); }); return () => { off = true; }; }, [r.from, r.to]);

  const have = useMemo(() => (d?.delegation_items || []).filter((i) => i.status !== "removed").map((i) => i.property_id), [d]);
  const plan = useMemo(() => (needAny(r) ? needPlan(properties, r, { swap, drop, used: have, busy: taken }) : null), [properties, r, swap, drop, have, taken]);
  useEffect(() => { const e = chat.current; if (e) e.scrollTop = e.scrollHeight; }, [log]);

  const send = (raw) => {
    const t = raw.trim(); if (!t) return; setText("");
    const [next, got] = needRead(r, t), reset = got[0] === "reset"; if (reset) { setSwap({}); setDrop([]); }
    const p = needAny(next) ? needPlan(properties, next, { swap: reset ? {} : swap, drop: reset ? [] : drop, used: have, busy: taken }) : null;
    const say = reset ? "All clear. What does the delegation need?" : p ? (got.length ? "" : "I did not find a number of people or a size in that, so the plan is unchanged. ") + needSay(next, p, full) : "How many people are coming, or which homes do they need? For example: 1 x 2-bedroom and 3 x 3-bedroom.";
    setR(next); setLog([...log, { me: true, t }, { t: say }].slice(-20));
  };
  const step = (k, n) => setR((x) => (k === "g" ? { ...x, guests: Math.max(0, Math.min(300, x.guests + n)) } : { ...x, size: { ...x.size, [k]: Math.max(0, Math.min(40, x.size[k] + n)) } }));
  const take = (x) => { const k = x.key.split("-")[0]; if (k in r.size && r.size[k]) step(k, -1); else setDrop([...drop, x.p.id]); setSwap(({ [x.key]: _gone, ...rest }) => rest); };
  const more = () => setR((x) => { const size = { ...x.size }, k = Math.max(1, Math.min(5, x.own ? plan.short : Math.ceil(plan.short / 2))); if (!Object.values(size).some(Boolean)) plan.list.forEach((p) => { size[Math.min(5, Math.max(1, Math.floor(n0(p.bedrooms)) || 1))]++; }); size[k]++; return { ...x, size }; });

  /* puts the homes into the delegation; a home that was taken in the meantime is left out and named */
  const put = async (del) => {
    let ok = 0; const bad = [];
    for (const p of plan.list) {
      try {
        const g = (await listGroups(p.id))[0]?.id || null, a = del.arrival || r.from, b = del.departure || r.to;
        if (g && (await groupAvailability(g, a, b)) < 1) { bad.push(p.title); continue; }
        await addItem({ delegation_id: del.id, property_id: p.id, group_id: g, units: 1, check_in: a, check_out: b, guests: n0(p.maxGuests) || null }); ok++;
      } catch { bad.push(p.title); }
    }
    if (r.guests && !del.total_guests) await updateDelegation(del.id, { total_guests: r.guests }).catch(() => {});
    refreshPropertyStages(); window.dispatchEvent(new Event("basket-changed"));
    if (ok) toast.success(`${plural(ok, "home")} added to ${del.name}`); if (bad.length) toast.error(`Not added: ${bad.join(", ")}`);
    nav(`/agent/delegations/${del.id}`);
  };
  const run = async (fn) => { setBusy(true); setErr(""); try { await fn(); } catch (e) { setErr(e.message || "Something went wrong. Please try again."); setBusy(false); } };
  const create = (e) => {
    e.preventDefault(); const n = name.trim().replace(/\s+/g, " "); if (!n) { setErr("Please type a name."); return; }
    run(async () => put(await createDelegation({ agent_id: agent.id, name: n, country: r.country || null, arrival: r.from, departure: r.to, total_guests: r.guests || null, preferred_location: r.town || null })));
  };

  const St = (k, t, v) => <div key={k} className="nst"><span>{t}</span><div><button type="button" aria-label={`Fewer: ${t}`} disabled={!v} onClick={() => step(k, -1)}>−</button><b>{v}</b><button type="button" aria-label={`More: ${t}`} onClick={() => step(k, 1)}>+</button></div></div>;
  return (
    <div className="v35 mx-auto w-full max-w-[1288px] px-5 md:px-6 vpage" id="need">
      {photoUi}
      <Link className="crumb" to={d ? `/agent/delegations/${d.id}` : "/agent/delegations"}><Ic n="back" />{d ? d.name : "All delegations"}</Link>
      <div className="vsec-head"><div><h1>Delegation planner</h1><span className="vcount">Write the requirement or tap the numbers. The proposal is calculated from the homes that are free.</span></div></div>
      <div className="ncols">
        <div className="nchat">
          <ul id="nLog" ref={chat} aria-live="polite">
            <li>What does {d ? d.name : "the delegation"} need? Write it the way the client says it.</li>
            {log.map((m, i) => <li key={i} className={m.me ? "me" : ""}>{m.t}</li>)}
            {!log.length && <li className="nex">{EXAMPLES.map((t) => <button key={t} type="button" onClick={() => send(t)}>{t}</button>)}</li>}
            {log.length > 0 && plan?.list.length > 0 && <li className="nex"><button type="button" onClick={() => out.current?.scrollIntoView({ behavior: "smooth", block: "start" })}><b>See the {plan.list.length === 1 ? "home" : `${plan.list.length} homes`}</b></button></li>}
          </ul>
          <form id="nForm" onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <label className="sr-only" htmlFor="nIn">Requirement</label>
            <textarea id="nIn" rows={2} maxLength={1500} placeholder="20 people, 1 x 2-bedroom, 3 x 3-bedroom, 15 minutes walk" enterKeyHint="send" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text); } }} />
            <button className="vbtn gold" aria-label="Send" disabled={loading && !properties.length}><Ic n="go" /></button>
          </form>
        </div>
        <div className="nset">
          {St("g", "People", r.guests)}{Object.entries(SIZE).map(([k, t]) => St(k, t, r.size[k]))}
          <div className="nw"><span>Walk to the Congress Centre</span><div className="pills">{[...WALKS, ...(WALKS.includes(r.walk) ? [] : [r.walk])].map((m) => <button key={m} className="vpill" type="button" aria-pressed={m === r.walk} onClick={() => setR({ ...r, walk: m })}>{m ? `${m} min` : "Any"}</button>)}</div></div>
          <label className="nown"><input type="checkbox" checked={r.own} onChange={(e) => setR({ ...r, own: e.target.checked })} /><span>One bedroom for each person</span></label>
          {(r.town || r.budget > 0 || r.wish.length > 0) && <p className="ndt"><span>{[r.town, r.budget > 0 && `up to ${chf(r.budget)}`, ...r.wish].filter(Boolean).join(" · ")}</span><button type="button" className="vtext" onClick={() => setR({ ...r, town: "", budget: 0, wish: [] })}>Clear</button></p>}
          <p className="ndt"><span>Stay</span><b>{span(r.from, r.to)}</b><button className="vtext" type="button" onClick={() => setSheet({ k: "dates" })}>Change</button></p>
        </div>
      </div>

      <div ref={out} style={{ scrollMarginTop: 110 }}>
        {plan && (
          <>
            <div className="nhead"><h2>Proposal</h2><dl>
              <div><dt>Homes</dt><dd>{plan.list.length}</dd></div><div><dt>Bedrooms</dt><dd>{plan.beds}</dd></div>
              <div className={plan.short ? "bad" : ""}><dt>{r.own ? "Own bedroom" : "Sleeps"}</dt><dd>{plan.sleeps}{r.guests > 0 && <small> of {r.guests}</small>}</dd></div>
              <div><dt>Farthest walk</dt><dd>{plan.far == null ? "To confirm" : `${plan.far} min`}</dd></div>
              {full && <div><dt>Rent + VAT</dt><dd>{plan.rent ? chf(plan.rent) : "On request"}</dd>{plan.rent > 0 && plan.noPrice > 0 && <small>{plural(plan.noPrice, "price")} on request</small>}</div>}
            </dl></div>
            {plan.short > 0 && plan.list.length > 0 && <p className="rmwarn mb-3"><Ic n="warn" /><span>{plan.short === 1 ? "1 person still needs" : `${plan.short} people still need`} a place.</span><button className="vpill" type="button" onClick={more}>Add a home</button></p>}
            <ul className="nrows">{plan.rows.map((x) => {
              if (!x.p) return <li key={x.key} className="nrow none"><span className="nno"><Ic n="warn" /></span><div><b>{SIZE[x.k]}: nothing free</b><small>Try a longer walk or another size.</small></div></li>;
              const p = x.p, w = walkOf(p), rent = full ? askRent(p, r) : null;
              return (
                <li key={x.key} className="nrow">
                  <button className="npic" type="button" onClick={() => view({ property: p })} aria-label={`Photos of ${p.title}`}>{p.gallery?.[0] && <img src={imgUrl(p.gallery[0], 300)} alt="" />}</button>
                  <div><Link to={`/property/${p.slug}`}><b>{p.title}</b></Link><small>{roomsOf(p)}{n0(p.maxGuests) ? ` · ${plural(p.maxGuests, "guest")}` : ""}</small><small>{w != null ? `${w} min walk to Congress` : "Walk to confirm"}{p.stage === "offered" ? " · Offered to another client" : ""}</small>{x.note && <em>{x.note}</em>}</div>
                  <div className="nend"><b>{rent == null ? "Price on request" : chf(rent)}</b><div><button className="vpill" type="button" onClick={() => setSheet({ k: "swap", x })}><Ic n="swap" />Swap</button><button className="vx" type="button" onClick={() => take(x)} aria-label={`Take ${p.title} out`}><Ic n="bin" /></button></div></div>
                </li>
              );
            })}</ul>
            {err && !sheet && <p className="ferr mt-3" role="alert">{err}</p>}
            {plan.list.length > 0 && <div className="nacts">
              {d && <button className="vbtn gold" type="button" disabled={busy} onClick={() => run(() => put(d))}>{busy ? "Adding…" : `Add to ${d.name}`}</button>}
              <button className={`vbtn ${d ? "soft" : "gold"}`} type="button" disabled={busy} onClick={() => { setErr(""); setName(r.country ? `${r.country} delegation` : ""); setSheet({ k: "new" }); }}>Create delegation</button>
              {!d && dels.length > 0 && <button className="vbtn soft" type="button" disabled={busy} onClick={() => setSheet({ k: "pick" })}>Add to an existing one</button>}
            </div>}
          </>
        )}
      </div>
      <p className="vcount vsmall">The planner works with fixed rules on this device. Nothing is booked or sent until you add the homes to a delegation and send a request.</p>

      {sheet?.k === "dates" && <DatesSheet r={r} onClose={() => setSheet(null)} onSave={(from, to) => { setR({ ...r, from, to }); setSheet(null); }} />}
      {sheet?.k === "swap" && <SwapSheet old={sheet.x.p} need={r} full={full} list={swapList(properties, sheet.x.p, [...plan.list.map((p) => p.id), ...have], r, taken)} onClose={() => setSheet(null)} onPick={(p) => { setSwap({ ...swap, [sheet.x.key]: p.id }); setSheet(null); toast.success(`Swapped for ${p.title}`); }} />}
      {sheet?.k === "new" && <Sheet title="Create delegation" onClose={() => setSheet(null)}>
        <form className="vform nnew" noValidate onSubmit={create}><label htmlFor="nnN">Delegation name</label><input id="nnN" maxLength={60} autoComplete="off" placeholder="For example Malaysia delegation" value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} />
          <p className="vcount vsmall">{plural(plan.list.length, "property")} · {span(r.from, r.to)}{r.guests ? ` · ${plural(r.guests, "guest")}` : ""}</p>{err && <p className="ferr" role="alert">{err}</p>}<button className="vbtn gold wide" disabled={busy}>{busy ? "Creating…" : "Create delegation"}</button></form>
      </Sheet>}
      {sheet?.k === "pick" && <Sheet title="Add to a delegation" onClose={() => setSheet(null)}>
        <ul className="know acct acts-c">{dels.map((x) => <li key={x.id}><button className="kr" type="button" disabled={busy} onClick={() => run(() => put(x))}><Flag d={x} /><span><b>{x.name}</b><small>{x.arrival && x.departure ? span(x.arrival, x.departure) : "Dates to add"}</small></span><em className="dtick"><Ic n="plus" /></em></button></li>)}</ul>{err && <p className="ferr" role="alert">{err}</p>}
      </Sheet>}
    </div>
  );
}
