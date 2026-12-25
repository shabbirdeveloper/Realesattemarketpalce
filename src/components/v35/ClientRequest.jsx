import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Sheet from "./Sheet.jsx";
import Ic from "./Ic.jsx";
import { useProperties } from "../../hooks/useProperties.js";
import { useFullAccess } from "../AgentLock.jsx";
import { imgUrl } from "../../utils/media.js";
import { askRead, askFind, askRent, askEmpty, capOf, ASKEX, ASKWISH } from "../../utils/clientRequest.js";
import { chf, n0, plural, nightsOf, today, TOWNS } from "../../utils/homes.js";
import { MAX_SELECTED } from "../../utils/selection.js";

/* Paste a client's WhatsApp or e-mail → what was understood → the homes that fit, best first → Send offer. */

function Fd({ id, t, on, children }) {
  return <div className={`askfd ${on ? "got" : ""}`}><label htmlFor={id}>{t}</label>{children}</div>;
}

export default function ClientRequest({ onClose, onSend, initial = "" }) {
  const { properties, loading } = useProperties();
  const { full } = useFullAccess();
  const [raw, setRaw] = useState(initial);
  const [r, setR] = useState(() => (initial.trim() ? askRead(initial) : null));
  const [err, setErr] = useState("");
  const [picks, setPicks] = useState([]);
  const [more, setMore] = useState(false);
  const box = useRef(null);

  const run = (text) => {
    const t = (text ?? raw).trim();
    if (!t) { setErr("Paste or type the message first."); box.current?.focus(); return; }
    setRaw(t.slice(0, 6000)); setErr(""); setR(askRead(t.slice(0, 6000)));
  };
  const paste = async () => {
    try {
      const t = (await navigator.clipboard.readText()).trim();
      if (!t) return setErr("No text is copied yet. Copy the message first.");
      run(t);
    } catch { setErr("The browser did not allow it. Please press and hold the box, then choose Paste."); box.current?.focus(); }
  };
  useEffect(() => { if (!r) setTimeout(() => box.current?.focus(), 60); }, [!r]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch) => setR((x) => ({ ...x, ...patch }));
  const bad = !r ? "" : r.from && r.from < today() ? "Check-in is in the past."
    : !r.from !== !r.to ? `Please add the ${r.from ? "check-out" : "check-in"} date too.`
      : r.from && r.to <= r.from ? "Check-out must be after check-in." : "";
  const asked = useMemo(() => (r && bad ? { ...r, from: null, to: null } : r), [r, bad]);
  const f = useMemo(() => (asked ? askFind(properties, asked, full) : null), [asked, properties, full]);
  // a new search ticks the best homes; the agent can change them
  useEffect(() => {
    if (!f) return;
    setMore(false);
    setPicks((f.team.length ? f.team : askEmpty(asked) ? [] : f.all.filter((x) => !x.miss.length).slice(0, 3)).map((x) => x.p.id));
  }, [f]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!r) {
    return (
      <Sheet title="Client request" onClose={onClose} className="acts-sheet">
        <p className="vcount">Paste the client’s WhatsApp or email. Rebook reads it and finds the homes that fit.</p>
        <form className="vform askf !mt-3" noValidate onSubmit={(e) => { e.preventDefault(); run(); }}>
          <label className="sr" htmlFor="askT">The client’s message</label>
          <textarea id="askT" ref={box} rows={8} maxLength={6000} placeholder="Paste the message here" value={raw} onChange={(e) => { setRaw(e.target.value); setErr(""); }}
            onPaste={(e) => { const t = e.clipboardData.getData("text/plain"); if (!raw.trim() && t.trim().length > 30) { e.preventDefault(); run(t); } }} />
          {err && <p className="err" role="alert">{err}</p>}
          <div className="askbtns">
            {!!navigator.clipboard?.readText && <button type="button" className="vpill" onClick={paste}><Ic n="paste" />Paste</button>}
            <button type="button" className="vpill" onClick={() => run(ASKEX)}>Try an example</button>
          </div>
          <button type="submit" className="vbtn gold wide"><Ic n="search" />Find homes</button>
        </form>
        <p className="phnote"><Ic n="lock" /><span>The message is read on your device and is not stored.</span></p>
      </Sheet>
    );
  }

  const team = f.team.length > 0; // for a group in several homes the size of one home is a fact, not a fault
  const list = team ? [...f.team, ...f.all.filter((x) => !f.team.some((y) => y.p === x.p))] : f.all;
  const rows = list.slice(0, more ? 40 : 6);
  const nights = asked.from && asked.to ? nightsOf(asked.from, asked.to) : 0;
  const big = r.guests && r.beds ? `sleeps ${r.guests} with ${plural(r.beds, "bedroom")}` : r.guests ? `sleeps ${r.guests}` : `has ${plural(r.beds, "bedroom")}`;
  const toggle = (id) => {
    if (!picks.includes(id) && picks.length >= MAX_SELECTED) return alert(`At most ${MAX_SELECTED} properties at once.`);
    setPicks(picks.includes(id) ? picks.filter((x) => x !== id) : [...picks, id]);
  };
  const chosen = picks.map((id) => f.all.find((x) => x.p.id === id)?.p).filter(Boolean);
  const rents = full ? chosen.map((p) => askRent(p, asked)) : [];
  const kn = rents.filter((x) => x != null), sum = kn.reduce((a, b) => a + b, 0), lo = Math.min(...kn), hi = Math.max(...kn);
  const over = team && r.budget && sum > r.budget ? `${chf(sum - r.budget)} over budget` : "";
  const facts = [
    ...(team ? [`Sleeps about ${chosen.reduce((a, p) => a + capOf(p), 0)}`, plural(chosen.reduce((a, p) => a + n0(p.bedrooms), 0), "bedroom")] : []),
    ...(!full ? [] : !kn.length ? ["Price on request"] : [(team ? chf(sum) : lo === hi ? chf(lo) : `${chf(lo)} to ${chf(hi).slice(4)}`) + (rents.length > kn.length ? `, ${rents.length - kn.length} to price` : "")]),
  ];
  const num = (id, key, max) => (
    <input id={id} type="number" inputMode="numeric" min="0" max={max} placeholder="Any" value={r[key] || ""} onChange={(e) => set({ [key]: Math.min(max, Math.max(0, Math.floor(+e.target.value || 0))) })} />
  );

  return (
    <Sheet title="Client request" onClose={onClose} className="acts-sheet asksheet">
      <div className="asktop">
        <p>{r.who || r.mail ? <>From <b>{r.who || r.mail}</b>{r.country ? ` · ${r.country}` : ""}</> : "Please check what was read, and change anything."}</p>
        <button type="button" className="vtext" onClick={() => setR(null)}>Edit message</button>
      </div>
      <div className="askgrid">
        <Fd id="aFrom" t="Check-in" on={r.from}><input id="aFrom" type="date" min={today()} value={r.from || ""} onChange={(e) => set({ from: e.target.value || null })} /></Fd>
        <Fd id="aTo" t="Check-out" on={r.to}><input id="aTo" type="date" min={today()} value={r.to || ""} onChange={(e) => set({ to: e.target.value || null })} /></Fd>
        <Fd id="aGuests" t="Guests" on={r.guests}>{num("aGuests", "guests", 300)}</Fd>
        <Fd id="aBeds" t="Bedrooms, at least" on={r.beds}>{num("aBeds", "beds", 100)}</Fd>
        <Fd id="aBaths" t="Bathrooms, at least" on={r.baths}>{num("aBaths", "baths", 100)}</Fd>
        <Fd id="aBudget" t="Budget for the rent, CHF" on={r.budget}>{num("aBudget", "budget", 9999999)}</Fd>
        <Fd id="aTown" t="Town" on={r.town}>
          <select id="aTown" value={r.town} onChange={(e) => set({ town: e.target.value })}><option value="">Any</option>{TOWNS.map((t) => <option key={t}>{t}</option>)}</select>
        </Fd>
        <Fd id="aWalk" t="Walk to Congress" on={r.walk}>
          <select id="aWalk" value={r.walk} onChange={(e) => set({ walk: +e.target.value })}>
            <option value="0">Any</option>
            {[...new Set([5, 10, 15, 20, 30, ...(r.walk ? [r.walk] : [])])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>Up to {n} min</option>)}
          </select>
        </Fd>
      </div>
      <div className="askwish" role="group" aria-label="Wishes">
        {ASKWISH.map(([w]) => <button key={w} type="button" aria-pressed={r.wish.includes(w)} onClick={() => set({ wish: r.wish.includes(w) ? r.wish.filter((x) => x !== w) : [...r.wish, w] })}>{w}</button>)}
      </div>
      {bad && <p className="err mt-2.5" role="alert">{bad}</p>}
      {(r.notes.length > 0 || r.other.length > 0) && (
        <div className="asknote"><Ic n="pen" /><div>{r.notes.map((t) => <p key={t}>{t}</p>)}{r.other.length > 0 && <p>Also mentioned: <b>{r.other.join(", ")}</b>. Please ask the owner.</p>}</div></div>
      )}

      {askEmpty(asked) && <p className="askhint">Nothing to search for was found in the message. Fill in what you know above.</p>}
      {!f.all.length ? <p className="askhint">{loading ? "Loading properties…" : "Nothing is free at the moment."}</p> : (
        <>
          <div className="asksay" role="status">
            {team ? (f.short ? <><b>Not enough space is free</b><span>All {f.team.length} free homes together are still too small for this group.</span></>
              : <><b>{f.team.length} homes together</b><span>No single free home {big}. The first {f.team.length} do, together.</span></>)
              : <><b>{f.good ? `${f.good} ${f.good === 1 ? "home fits" : "homes fit"}` : "No perfect fit"}</b><span>{f.all.length > f.good ? `${f.all.length - f.good} ${f.good ? "more come close" : "come close"}, best first` : "Best first"}</span></>}
          </div>
          <ul className="askls">
            {rows.map((x) => {
              const p = x.p, on = picks.includes(p.id), rent = full ? askRent(p, asked) : null;
              const miss = team ? x.miss.filter((c) => c.w < 5) : x.miss;
              const own = team ? [r.guests && n0(p.maxGuests) ? `Sleeps ${p.maxGuests}` : "", r.beds ? plural(n0(p.bedrooms), "bedroom") : ""].filter(Boolean).map((t) => ({ ok: true, t })) : [];
              return (
                <li key={p.id} className={`askrow ${on ? "on" : ""}`}>
                  <label>
                    <input type="checkbox" checked={on} onChange={() => toggle(p.id)} aria-label={`Select ${p.title}`} /><span className="asktick" aria-hidden="true"><Ic n="tick" /></span>
                    {p.gallery?.[0] ? <img src={imgUrl(p.gallery[0], 300)} alt="" /> : <i className="sugnoimg !h-[54px]" />}
                    <span className="askt"><b>{p.title}</b><small>{!full ? p.location : rent == null ? "Price on request" : <><strong>{chf(rent)}</strong> {nights && nights !== 7 ? `for ${plural(nights, "night")}, estimate` : "for the WEF week"}</>}{p.vendorCode ? ` · ${p.vendorCode}` : ""}</small></span>
                  </label>
                  <Link className="askview" to={`/property/${p.slug}`} target="_blank" aria-label={`Open ${p.title} in a new tab`}><Ic n="next" /></Link>
                  <p className="askc">
                    <em className={`phm ${miss.length ? "" : x.open.length ? "near" : "same"}`}>{miss.length ? `${plural(miss.length, "point")} off` : x.open.length ? `${team ? "Suits" : "Fits"}, ${x.open.length} to confirm` : team ? "Suits the group" : "Fits everything"}</em>
                    {[...miss, ...x.open, ...own, ...x.c.filter((c) => c.ok && !(team && c.w >= 4))].map((c) => (
                      <span key={c.t} className={c.ok ? "yes" : c.ok === false ? "no" : "tba"}>{c.ok ? <Ic n="check" /> : c.ok === false ? <Ic n="close" /> : <i aria-hidden="true">?</i>}{c.t}</span>
                    ))}
                  </p>
                </li>
              );
            })}
          </ul>
          {!more && list.length > rows.length && <button type="button" className="vpill askmore" onClick={() => setMore(true)}>Show {Math.min(40, list.length) - rows.length} more</button>}
        </>
      )}
      <div className="askfoot">
        <p>{chosen.length ? <><b>{plural(chosen.length, "home")} selected</b><span>{facts.join(" · ")}{over && <> · <i className="over">{over}</i></>}</span></> : <><b>Nothing selected</b><span>Tick the homes to offer</span></>}</p>
        <button type="button" className="vbtn gold" disabled={!chosen.length || !!bad}
          onClick={() => onSend(chosen.map((p) => p.id), { who: r.who, mail: r.mail, tel: r.tel, guests: r.guests, country: r.country, from: r.from, to: r.to })}>
          <Ic n="send" />Send offer
        </button>
      </div>
    </Sheet>
  );
}
