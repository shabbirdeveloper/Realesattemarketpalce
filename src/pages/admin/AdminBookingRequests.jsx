import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Settings2 } from "lucide-react";
import { cdn } from "../../config/cloudinary.js";
import { chf } from "../../services/booking.js";
import { offerSettings, adminRequests, automationState, cancelRequest, closeRequest, makeOffer, retryEvent, setExpiry } from "../../services/bookingRequests.js";
import { listPrice, notSetUp, requestError, hoursText, timeLeft } from "../../utils/requests.js";
import { listAllBookings } from "../../services/bookings.js";
import { STATES, stateOf } from "../../utils/bookings.js";
import OfferSettings, { HoursField } from "../../components/booking/OfferSettings.jsx";
import { Countdown, FIELD, GOLD, LINE, StatusPill, Timeline, day, moment, nights, useServerNow } from "../../components/booking/parts.jsx";

const TABS = [["review", "To check", ["review"]], ["offered", "Offers open", ["offered"]], ["wait", "Waiting for the owner", ["pending", "awaiting_vendor"]], ["accepted", "Reserved", ["accepted"]], ["closed", "Closed", ["declined", "expired", "unavailable", "cancelled"]]];
const CLASS = { available: "Available", unavailable: "Not available", partially_available: "Partly available", alternative_offered: "Alternative offered", more_information: "More information needed", manual_review: "Please read",
  price_quotation: "Price offer", deposit_requirement: "Asks for a deposit", booking_confirmation: "Booking confirmation", cancellation_request: "Wants to cancel", buyback_response: "About a buyback" };
const STEP = { "booking.request.created": "E-mail to the owner", "vendor.email.received": "Reading the reply" };

function Mail({ m }) {
  const a = m.analysis, facts = a ? [["Dates", a.dates], ["Price", a.price ? `${a.currency || "CHF"} ${Number(a.price).toLocaleString("en-US")}` : ""], ["Deposit", a.deposit], ["Extra costs", a.extra_charges], ["Conditions", a.conditions], ["Alternative", a.alternative]].filter((x) => x[1]) : [];
  return (
    <div className="rounded-2xl border border-[#e0dbd0] bg-white p-3.5 text-sm">
      <p className="text-charcoal/60"><b className="text-charcoal">{m.direction === "in" ? "Reply" : "Sent"}</b> · {m.address} · {moment(m.created_at)}</p>
      {!m.trusted && <p className="mt-1 font-semibold text-red-600">This reply came from another address than the one we wrote to.</p>}
      {a && (
        <div className="mt-2 rounded-xl bg-[#f3efe4] p-3">
          <p><b>{CLASS[a.topic || a.classification] || "Please read"}</b>{a.by === "ai" ? ` · ${Math.round((a.confidence || 0) * 100)}% sure` : " · no AI service connected"}</p>
          {a.summary && <p className="mt-0.5">{a.summary}</p>}
          {facts.length > 0 && <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">{facts.map(([k, v]) => [<dt key={k} className="text-charcoal/60">{k}</dt>, <dd key={`${k}v`}>{v}</dd>])}</dl>}
        </div>
      )}
      <details className="mt-2" open={m.direction === "in"}>
        <summary className="cursor-pointer font-semibold text-[#765920]">{m.subject || "Mail"}</summary>
        <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words font-sans text-charcoal/80">{m.body}</pre>
      </details>
    </div>
  );
}

function OfferForm({ r, hours, onSend, onBack, busy }) {
  const list = listPrice(r.properties?.numeric_price, r.check_in, r.check_out), seen = [...r.vendor_messages].reverse().find((m) => m.direction === "in")?.analysis;
  const [f, setF] = useState(() => ({ price: r.price_minor ? r.price_minor / 100 : list || "", deposit: r.deposit_minor ? r.deposit_minor / 100 : list ? Math.round(list * 0.1) : "", conditions: r.conditions || seen?.conditions || "", hours: "" }));
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ok = Number(f.price) > 0 && Number(f.deposit) >= 0 && (f.hours === "" || (f.hours >= 1 && f.hours <= 2160));
  return (
    <form className="mt-3 grid gap-3 rounded-2xl border border-gold bg-white p-4 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); if (ok) onSend({ price: Number(f.price), deposit: Number(f.deposit) || 0, conditions: f.conditions.trim(), hours: f.hours || null }); }}>
      <label className="text-sm font-semibold">Price for {nights(r)} nights, CHF<input type="number" min="1" step="1" required className={`${FIELD} mt-1`} value={f.price} onChange={set("price")} />{list && <span className="mt-1 block font-normal text-charcoal/60">List price: CHF {list.toLocaleString("en-US")}</span>}</label>
      <label className="text-sm font-semibold">Refundable deposit, CHF<input type="number" min="0" step="1" className={`${FIELD} mt-1`} value={f.deposit} onChange={set("deposit")} /></label>
      <div><label htmlFor={`oh${r.id}`} className="mb-1 block text-sm font-semibold">Time to accept</label><HoursField id={`oh${r.id}`} value={f.hours} onChange={(h) => setF({ ...f, hours: h })} empty={`Standard (${hoursText(hours)})`} /></div>
      <label className="text-sm font-semibold sm:col-span-3">Conditions the agent will see<textarea rows={2} maxLength={2000} className={`${FIELD} mt-1 py-2`} value={f.conditions} onChange={set("conditions")} /></label>
      <div className="flex flex-wrap gap-2 sm:col-span-3"><button className={GOLD} disabled={busy || !ok}>Send offer</button><button type="button" className={LINE} onClick={onBack}>Back</button></div>
    </form>
  );
}

function Row({ r, now, hours, act, busy, state }) {
  const [form, setForm] = useState(""), [until, setUntil] = useState("");
  const late = r.status === "offered" && new Date(r.offer_expires_at) <= now, can = ["pending", "awaiting_vendor", "review", "expired", "unavailable"].includes(r.status) && new Date(r.check_in) > new Date();
  const go = async (fn, text) => { if (await act(r.id, fn, text)) setForm(""); };
  return (
    <li className="rounded-[24px] border border-[#e0dbd0] bg-[#fcfbf7] p-4">
      <div className="flex items-start gap-3.5">
        {r.photo ? <img src={cdn(r.photo, 300)} alt="" className="h-16 w-20 shrink-0 rounded-xl object-cover" /> : <span className="h-16 w-20 shrink-0 rounded-xl bg-mist" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {r.properties?.slug ? <Link to={`/property/${r.properties.slug}`} className="font-bold underline-offset-2 hover:underline">{r.property_title}</Link> : <b>{r.property_title}</b>}
            {r.properties?.vendor_code && <span className="rounded bg-charcoal px-1.5 py-0.5 text-[10px] font-bold text-white">{r.properties.vendor_code}</span>}
            <StatusPill status={r.status} late={late} />
            {["conf", "signed", "booked"].includes(state) && <span className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${state === "booked" ? "border-[#bfdccd] bg-[#e6f2ec] text-[#14573a]" : "border-[#e3d1a8] bg-[#f3ead7] text-[#5f4717]"}`}>{STATES[state].o}</span>}
          </div>
          <p className="mt-0.5 text-sm text-charcoal/70">{day(r.check_in)} to {day(r.check_out)} · {nights(r)} nights{r.guests ? ` · ${r.guests} guests` : ""}</p>
          <p className="text-sm text-charcoal/70">{r.agents?.name}{r.delegations?.name ? ` · ${r.delegations.name}` : ""} · <span className="text-charcoal/50">{r.reference}, {moment(r.created_at)}</span></p>
          {r.note && <p className="mt-1 text-sm italic">“{r.note}”</p>}
        </div>
      </div>
      {r.status === "review" && r.review_reason && <p className="mt-3 rounded-xl bg-[#fdf3dc] px-3.5 py-2.5 text-sm font-semibold text-[#6b4e12]">{r.review_reason}</p>}
      {r.price_minor && ["offered", "accepted", "expired", "declined"].includes(r.status) && <p className="mt-3 text-sm"><b>{chf(r.price_minor)}</b>{r.deposit_minor > 0 && ` · deposit ${chf(r.deposit_minor)}`}{r.conditions && ` · ${r.conditions}`}</p>}
      {r.status === "offered" && <div className="mt-2"><Countdown until={r.offer_expires_at} from={r.offered_at} now={now} /></div>}
      {r.vendor_messages.length > 0 && (r.status === "review"
        ? <div className="mt-3 space-y-2">{[...r.vendor_messages].reverse().map((m) => <Mail key={m.id} m={m} />)}</div>
        : <details className="mt-3 text-sm"><summary className="w-fit cursor-pointer font-semibold text-[#765920] underline underline-offset-2">E-mails with the owner ({r.vendor_messages.length})</summary><div className="mt-2 space-y-2">{r.vendor_messages.map((m) => <Mail key={m.id} m={m} />)}</div></details>)}

      {form === "offer" && <OfferForm r={r} hours={hours} busy={busy} onBack={() => setForm("")} onSend={(v) => go(() => makeOffer(r.id, v), "Offer sent to the agent.")} />}
      {form === "time" && (
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); go(() => setExpiry(r.id, new Date(until)), "New end time saved."); }}>
          <label className="text-sm font-semibold">Offer ends (time of this computer)<input type="datetime-local" required className={`${FIELD} mt-1`} value={until} onChange={(e) => setUntil(e.target.value)} /></label>
          <button className={GOLD} disabled={busy}>Save</button><button type="button" className={LINE} onClick={() => setForm("")}>Back</button>
        </form>
      )}
      {!form && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Link to={`/booking/${r.id}${state === "signed" ? "/contract" : ""}`} className={state === "signed" ? GOLD : LINE}>{state === "signed" ? "Sign the contract" : "Open booking"}</Link>
          {can && <button type="button" disabled={busy} className={r.status === "review" ? GOLD : LINE} onClick={() => setForm("offer")}>{r.status === "expired" ? "Offer again" : "Make offer"}</button>}
          {["pending", "awaiting_vendor", "review"].includes(r.status) && <button type="button" disabled={busy} className={LINE} onClick={() => { const n = window.prompt("Not available. Note for the agent (optional):"); if (n !== null) go(() => closeRequest(r.id, n), "The agent was told."); }}>Not available</button>}
          {r.status === "offered" && !late && <button type="button" disabled={busy} className={LINE} onClick={() => setForm("time")}>Change end time</button>}
          {["pending", "awaiting_vendor", "review", "offered", "accepted"].includes(r.status) && !["signed", "booked"].includes(state) && <button type="button" disabled={busy} className="px-2 py-2 text-sm font-semibold text-charcoal/55 underline underline-offset-2 hover:text-red-600"
            onClick={() => window.confirm(r.status === "accepted" ? "Cancel this reservation? The dates become free again." : "Cancel this request?") && go(() => cancelRequest(r.id), "Cancelled.")}>{r.status === "accepted" ? "Cancel reservation" : "Cancel"}</button>}
          <Timeline log={r.booking_request_log} />
        </div>
      )}
    </li>
  );
}

/** Admin: every booking request from the first mail to the reservation. */
export default function AdminBookingRequests() {
  const [rows, setRows] = useState(null), [auto, setAuto] = useState(null), [tab, setTab] = useState(""), [err, setErr] = useState(""), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false), [cfg, setCfg] = useState(null), [sets, setSets] = useState(false), [docs, setDocs] = useState(new Map());
  const load = useCallback(async () => {
    try { setRows(await adminRequests()); setErr(""); automationState().then(setAuto).catch(() => {}); listAllBookings().then((x) => setDocs(new Map(x.map((b) => [b.id, b])))).catch(() => {}); }
    catch (e) { setRows((r) => r || []); setErr(notSetUp(e) ? "setup" : "The requests could not be loaded."); }
  }, []);
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 30000); return () => clearInterval(t); }, [load]);
  useEffect(() => { offerSettings().then(setCfg).catch(() => {}); }, []);
  const now = useServerNow((rows || []).some((r) => r.status === "offered"));
  const count = useMemo(() => Object.fromEntries(TABS.map(([k, , st]) => [k, (rows || []).filter((r) => st.includes(r.status)).length])), [rows]);
  if (!rows) return <p className="text-charcoal/50">Loading…</p>;
  if (err === "setup") return <div><h1 className="font-heading text-2xl font-bold">Booking requests</h1><p className="mt-3 max-w-xl text-charcoal/70">Not switched on yet. Run <b>supabase/schema_requests_fix31.sql</b> in the Supabase SQL Editor, then reload this page.</p></div>;

  const cur = tab || TABS.find(([k]) => count[k])?.[0] || "review", list = rows.filter((r) => TABS.find(([k]) => k === cur)[2].includes(r.status));
  const act = async (id, fn, text) => {
    setBusy(true); setMsg(null); let ok = false;
    try { await fn(); setMsg({ text }); ok = true; } catch (e) { setMsg({ bad: true, text: requestError(e) }); }
    await load(); setBusy(false); return ok;
  };
  const oldest = auto?.waiting[0], stuck = oldest && Date.now() - new Date(oldest.created_at) > 15 * 6e4;
  const toSign = [...docs.values()].filter((b) => stateOf(b, now) === "signed");
  const ref = (id) => rows.find((r) => r.id === id);
  const tokens = (auto?.ai || []).reduce((n, a) => n + a.tokens_in + a.tokens_out, 0);
  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-bold tracking-[-.02em] text-charcoal">Booking requests</h1>
        <button type="button" className={LINE} aria-expanded={sets} onClick={() => setSets(!sets)}><Settings2 className="h-4 w-4" />Offer settings</button>
      </div>
      {sets && <section className="mt-4 rounded-[24px] border border-[#e0dbd0] bg-[#fcfbf7] p-5"><OfferSettings onHours={setCfg} /></section>}
      {err && <p role="alert" className="mt-4 font-semibold text-red-600">{err}</p>}
      {msg && <p role="status" className={`mt-4 rounded-2xl px-4 py-3 text-sm font-semibold ${msg.bad ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>{msg.text}</p>}
      {toSign.length > 0 && <div className="mt-4 rounded-2xl border border-gold bg-[#fdf8ea] px-4 py-3 text-sm"><b>{toSign.length === 1 ? "1 contract waits" : `${toSign.length} contracts wait`} for your signature.</b> {toSign.map((b) => <Link key={b.id} to={`/booking/${b.id}/contract`} className="mr-3 inline-block font-semibold text-[#765920] underline underline-offset-2">{b.property_title}</Link>)}</div>}
      {stuck && <p className="mt-4 rounded-2xl bg-[#fdf3dc] px-4 py-3 text-sm text-[#6b4e12]"><b>{auto.waiting.length} automatic step{auto.waiting.length === 1 ? " is" : "s are"} waiting for {timeLeft(Date.now() - new Date(oldest.created_at))}.</b> {oldest.last_error ? `Last answer: ${oldest.last_error}` : "The timer that sends and reads the mails does not seem to run."}</p>}
      {auto?.failed.length > 0 && (
        <section className="mt-4 rounded-2xl bg-red-50 p-4 text-sm" aria-label="Failed steps">
          <b className="text-red-700">Failed automatic steps</b>
          <ul className="mt-1 divide-y divide-red-100">{auto.failed.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"><span className="min-w-0 flex-1 basis-60"><b>{STEP[e.type] || e.type}</b> · {ref(e.entity_id)?.property_title || ""} {ref(e.entity_id)?.reference || ""}<span className="block text-red-700">{e.last_error}</span></span><button type="button" className={LINE} disabled={busy} onClick={() => act(e.id, () => retryEvent(e.id), "It will be tried again in the next minutes.")}>Try again</button></li>
          ))}</ul>
        </section>
      )}
      <div className="mt-5 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Show">
        {TABS.map(([k, label]) => <button key={k} type="button" aria-pressed={cur === k} onClick={() => setTab(k)} className={`min-h-[42px] shrink-0 rounded-full border px-4 text-sm font-semibold ${cur === k ? "border-charcoal bg-charcoal text-white" : "border-[#b5ad9d] bg-[#fcfbf7]"}`}>{label} <span className={`tabular-nums ${cur === k ? "text-white/70" : "text-charcoal/50"}`}>{count[k]}</span></button>)}
      </div>
      {list.length ? <ul className="mt-4 space-y-3">{list.map((r) => <Row key={r.id} r={r} state={docs.has(r.id) ? stateOf(docs.get(r.id), now) : ""} now={now} act={act} busy={busy} hours={cfg?.perAgent?.[r.agent_id] || cfg?.hours || 48} />)}</ul>
        : <p className="mt-6 text-charcoal/60">Nothing here at the moment.</p>}
      {auto && <p className="mt-8 text-sm text-charcoal/55">AI, last 30 days: {auto.ai.length ? `${auto.ai.length >= 1000 ? "1000+" : auto.ai.length} call${auto.ai.length === 1 ? "" : "s"}, ${auto.ai.filter((a) => !a.ok).length} failed, ${tokens.toLocaleString("en-US")} tokens` : "not used. Without an AI key every reply waits here for you."}</p>}
    </div>
  );
}
