import { useEffect, useState } from "react";
import { offerSettings, saveOfferSettings, saveAgentHours } from "../../services/bookingRequests.js";
import { PRESETS, hoursText, requestError } from "../../utils/requests.js";
import { FIELD, GOLD, LINE } from "./parts.jsx";

const valid = (h) => Number.isInteger(h) && h >= 1 && h <= 2160;

/** Presets plus "Custom". value = hours, or "" for the empty option. */
export function HoursField({ id, value, onChange, empty }) {
  const [custom, setCustom] = useState(value !== "" && !PRESETS.includes(value));
  return (
    <div className="flex gap-2">
      <select id={id} className={FIELD} value={custom ? "custom" : value} onChange={(e) => { const v = e.target.value; setCustom(v === "custom"); if (v !== "custom") onChange(v === "" ? "" : Number(v)); }}>
        {empty && <option value="">{empty}</option>}
        {PRESETS.map((h) => <option key={h} value={h}>{hoursText(h)}</option>)}
        <option value="custom">Custom…</option>
      </select>
      {custom && <label className="flex shrink-0 items-center gap-2 text-sm"><input type="number" min="1" max="2160" aria-label="Hours" className={`${FIELD} !w-24`} value={value} onChange={(e) => onChange(e.target.value === "" ? "" : Math.trunc(Number(e.target.value)))} />hours</label>}
    </div>
  );
}

function AgentRow({ a, hours, standard, onSaved }) {
  const [v, setV] = useState(hours ?? ""), [busy, setBusy] = useState(false);
  const save = async (h) => {
    setBusy(true);
    try { await saveAgentHours(a.id, h || null); setV(h || ""); onSaved(a.id, h || null); } catch (e) { alert(requestError(e)); }
    setBusy(false);
  };
  return (
    <li className="grid items-center gap-2 py-2.5 sm:grid-cols-[1fr_minmax(0,300px)_auto]">
      <label htmlFor={`h${a.id}`} className="font-semibold">{a.name}</label>
      <HoursField key={hours ?? "std"} id={`h${a.id}`} value={v} onChange={setV} empty={`Standard (${hoursText(standard)})`} />
      <span className="flex min-w-[88px] gap-2">
        {v !== (hours ?? "") && <button type="button" className={GOLD} disabled={busy || (v !== "" && !valid(v))} onClick={() => save(v)}>Save</button>}
        {hours != null && v === hours && <button type="button" className={LINE} disabled={busy} onClick={() => save(null)}>Reset</button>}
      </span>
    </li>
  );
}

/** How long an agent has to accept an offer, and who makes the offer. */
export default function OfferSettings({ onHours }) {
  const [s, setS] = useState(null), [f, setF] = useState(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), [find, setFind] = useState("");
  useEffect(() => { offerSettings().then((x) => { setS(x); setF({ hours: x.hours, mode: x.mode }); onHours?.(x); }).catch(() => setMsg("The settings could not be loaded.")); /* eslint-disable-next-line */ }, []);
  if (!f) return <p className="text-sm text-charcoal/60">{msg || "Loading…"}</p>;
  const save = async (next) => {
    setBusy(true); setMsg("");
    try { await saveOfferSettings(next.hours, next.mode); const x = { ...s, ...next }; setS(x); setF(next); onHours?.(x); setMsg("Saved. Open offers keep their time."); } catch (e) { setMsg(requestError(e)); }
    setBusy(false);
  };
  const agents = s.agents.filter((a) => (find ? a.name.toLowerCase().includes(find.toLowerCase()) : s.perAgent[a.id] != null));
  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor="std-hours" className="mb-1.5 block text-sm font-semibold">Time to accept an offer</label>
          <HoursField key={s.hours} id="std-hours" value={f.hours} onChange={(hours) => setF({ ...f, hours })} />
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">When the owner clearly says yes</legend>
          {[["auto", "Send the offer automatically at our list price"], ["manual", "I check every reply and send the offer myself"]].map(([k, t]) => (
            <label key={k} className="flex cursor-pointer items-center gap-2.5 py-1 text-[15px]"><input type="radio" name="mode" className="h-4 w-4 accent-[#1a1a1a]" checked={f.mode === k} onChange={() => setF({ ...f, mode: k })} />{t}</label>
          ))}
        </fieldset>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={GOLD} disabled={busy || !valid(f.hours) || (f.hours === s.hours && f.mode === s.mode)} onClick={() => save(f)}>Save</button>
        {(s.hours !== 48 || s.mode !== "auto") && <button type="button" className={LINE} disabled={busy} onClick={() => save({ hours: 48, mode: "auto" })}>Reset to standard</button>}
        {msg && <span role="status" className="text-sm font-semibold text-charcoal/70">{msg}</span>}
      </div>
      <div>
        <h3 className="font-bold">Other times for single agents</h3>
        <input type="search" className={`${FIELD} mt-2 max-w-sm`} placeholder="Find an agent" aria-label="Find an agent" value={find} onChange={(e) => setFind(e.target.value)} />
        {agents.length > 0 ? (
          <ul className="mt-2 divide-y divide-[#e8e2d4]">
            {agents.slice(0, 20).map((a) => <AgentRow key={a.id} a={a} hours={s.perAgent[a.id]} standard={s.hours} onSaved={(id, h) => { const perAgent = { ...s.perAgent }; if (h) perAgent[id] = h; else delete perAgent[id]; const x = { ...s, perAgent }; setS(x); onHours?.(x); }} />)}
          </ul>
        ) : <p className="mt-2 text-sm text-charcoal/60">{find ? "No agent with this name." : "All agents have the standard time."}</p>}
      </div>
    </div>
  );
}
