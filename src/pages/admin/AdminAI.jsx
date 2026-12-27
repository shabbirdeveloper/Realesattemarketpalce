import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { overview, aiConfiguration, saveSettings, saveModule, savePrice, saveUserLimit, conversationList, events, reviews, reviewDone, approvals, toolRuns, usageRows, configLog, testProviders } from "../../services/ai.js";
import { retryEvent } from "../../services/bookingRequests.js";
import Review from "../../components/ai/Review.jsx";
import { BTN, FIELD, GOLD, LINE } from "../../components/booking/parts.jsx";

const TABS = [["overview", "Overview"], ["config", "Configuration"], ["modules", "Modules"], ["chats", "Conversations"], ["events", "Workflows and events"], ["approvals", "Approvals"], ["review", "Manual review"], ["usage", "Usage and costs"], ["security", "Security"], ["log", "Activity"]];
const EVENT = { "booking.request.created": "Booking request: e-mail to the owner", "vendor.email.received": "Reply of an owner: read and sort", "proposal.submitted": "Proposal submitted: check", "contract.issued": "Documents issued: check", "booking.offer.created": "Offer created", "booking.offer.accepted": "Offer accepted", "booking.offer.expired": "Offer expired", "proposal.approved": "Proposal approved", "proposal.rejected": "Proposal rejected", "booking.created": "Booking created", "payment.verified": "Payment recorded", "property.created": "Property added" };
const STATE = { OK: "Works", NO_KEY: "No API key in Vercel", NO_MODEL: "No model chosen", BAD_KEY: "The API key is refused", NO_CREDIT: "No credit on the API account", BAD_MODEL: "This model does not exist or is not allowed", RATE_LIMIT: "Too many requests at the moment", TIMEOUT: "No answer in time", OVERLOADED: "The service is busy" };
const STATUS = { pending: "Waiting", approved: "Confirmed", rejected: "Cancelled", expired: "Too old", executed: "Done", failed: "Failed", processing: "Running", done: "Done" };
const num = (n) => Number(n || 0).toLocaleString("en-US"), usd = (n) => `$${Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: Number(n) > 0 && Number(n) < 1 ? 4 : 2 })}`;
const at = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "");
const CARD = "rounded-[20px] border border-[#e0dbd0] bg-[#fcfbf7]", bad = (e) => (/BAD_VALUE: (\w+)/.exec(e?.message || "") ? "One value is outside the allowed range." : /ADMIN_ONLY/.test(e?.message) ? "This module is only for the admin." : /NOT_AVAILABLE/.test(e?.message) ? "This module cannot be switched on yet." : "It could not be saved.");
const missing = (e) => ["42P01", "PGRST202", "PGRST205", "42883"].includes(e?.code);

function useLoad(fn, deps = []) {
  const [s, set] = useState({ data: null, error: null }), load = useCallback(() => fn().then((data) => set({ data, error: null })).catch((error) => set({ data: null, error })), deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]); return { ...s, load };
}
const Wait = ({ s, children }) => (s.error ? (missing(s.error) ? <p className="max-w-xl text-charcoal/70">Not switched on yet. Run <b>supabase/schema_ai_fix33.sql</b> in the Supabase SQL Editor, then reload this page.</p> : <p role="alert" className="font-semibold text-red-700">This could not be loaded.</p>) : !s.data ? <p className="text-charcoal/50">Loading…</p> : children(s.data));
const Table = ({ head, rows, empty = "Nothing here yet." }) => (rows.length ? <div className={`${CARD} overflow-x-auto`}><table className="w-full text-left text-sm"><thead><tr className="border-b border-[#e0dbd0] text-charcoal/60">{head.map((h, i) => <th key={i} className="whitespace-nowrap px-4 py-3 font-semibold">{h}</th>)}</tr></thead><tbody className="divide-y divide-[#ece7da]">{rows}</tbody></table></div> : <p className="text-charcoal/60">{empty}</p>);
const Td = ({ children, className = "" }) => <td className={`px-4 py-2.5 align-top ${className}`}>{children}</td>;

/* ---------- overview ---------- */
function Bars({ days, value, label }) {
  const [on, setOn] = useState(null), max = Math.max(1, ...days.map((d) => Number(d[value]))), pick = days[on ?? days.length - 1], fmt = value === "usd" ? usd : num;
  return (
    <figure className={`${CARD} p-4`}>
      <figcaption className="flex justify-between gap-3 text-sm"><b>{label}</b><span className="tabular-nums text-charcoal/65">{new Date(`${pick.day}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}: {fmt(pick[value])}</span></figcaption>
      <div className="mt-3 flex h-28 items-end gap-[2px]" onMouseLeave={() => setOn(null)} role="img" aria-label={`${label} per day, highest ${fmt(max)}`}>
        {days.map((d, i) => <span key={d.day} onMouseEnter={() => setOn(i)} className="flex h-full min-w-0 flex-1 items-end"><i className={`block w-full rounded-t-[3px] ${on === i ? "bg-charcoal" : "bg-gold"}`} style={{ height: Number(d[value]) ? `${Math.max(3, (Number(d[value]) / max) * 100)}%` : "1px" }} /></span>)}
      </div>
    </figure>
  );
}
function Overview({ go }) {
  const [days, setDays] = useState(30), s = useLoad(() => overview(days), [days]);
  return <Wait s={s}>{(o) => (
    <div className="space-y-5">
      <div className="flex gap-2" role="group" aria-label="Period">{[[1, "Today"], [7, "7 days"], [30, "30 days"], [90, "90 days"]].map(([d, t]) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={`${BTN} !px-4 border ${days === d ? "border-charcoal bg-charcoal text-white" : "border-[#b5ad9d] bg-[#fcfbf7]"}`}>{t}</button>)}</div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Questions in the chat", o.chat.questions, `${num(o.chat.direct)} without AI`], ["AI calls", o.usage.calls, `${num(o.usage.interactive)} chat, ${num(o.usage.autonomous)} automatic`], ["Failed AI calls", o.usage.failed, o.usage.calls ? `${Math.round((o.usage.failed / o.usage.calls) * 100)}%` : ""], ["Average answer time", `${(o.usage.avg_ms / 1000).toFixed(1)} s`, "per call"],
          ["Tokens", num(o.usage.tokens_in + o.usage.tokens_out), `${num(o.usage.tokens_out)} written`], ["Estimated cost", usd(o.usage.usd), o.usage.unpriced ? `${o.usage.unpriced} calls without a price` : "from your price list"], ["Automatic steps done", o.events.done, `${num(o.events.pending)} waiting, ${num(o.events.failed)} failed`], ["Reminders sent", o.alerts.created, `${num(o.alerts.open)} open`],
        ].map(([t, v, sub]) => <div key={t} className={`${CARD} p-4`}><dt className="text-sm text-charcoal/60">{t}</dt><dd className="mt-1 text-2xl font-bold tabular-nums">{typeof v === "number" ? num(v) : v}</dd><dd className="text-[13px] text-charcoal/55">{sub}</dd></div>)}
      </dl>
      <div className="flex flex-wrap gap-2">{o.reviews > 0 && <button type="button" className={GOLD} onClick={() => go("review")}>{o.reviews} to check</button>}{o.events.failed > 0 && <button type="button" className={LINE} onClick={() => go("events")}>{o.events.failed === 1 ? "1 failed step" : `${o.events.failed} failed steps`}</button>}{o.approvals > 0 && <button type="button" className={LINE} onClick={() => go("approvals")}>{o.approvals} waiting for a confirmation</button>}</div>
      {days > 1 && <div className="grid gap-3 lg:grid-cols-2"><Bars days={o.days} value="calls" label="AI calls" /><Bars days={o.days} value="tokens" label="Tokens" /></div>}
    </div>
  )}</Wait>;
}

/* ---------- configuration ---------- */
const N = ({ id, label, hint, f, set }) => <label className="block text-sm font-semibold" htmlFor={id}>{label}<input id={id} type="number" min="0" step={id === "month_usd" ? "0.5" : "1"} className={`${FIELD} mt-1`} value={f[id] ?? ""} onChange={(e) => set({ ...f, [id]: e.target.value })} />{hint && <span className="mt-1 block font-normal text-charcoal/60">{hint}</span>}</label>;
function Config({ s }) {
  const [f, setF] = useState(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState(null), [test, setTest] = useState(null);
  useEffect(() => { if (s.data?.config) setF(s.data.config); }, [s.data]);
  if (!f) return <Wait s={s}>{() => null}</Wait>;
  const save = async (e) => { e.preventDefault(); setBusy(true); setMsg(null); try { await saveSettings(f); await s.load(); setMsg({ t: "Saved." }); } catch (x) { setMsg({ bad: 1, t: bad(x) }); } setBusy(false); };
  const run = async () => { setTest("busy"); try { setTest(await testProviders()); } catch (x) { setTest(x.message); } };
  const model = (k) => (e) => setF({ ...f, models: { ...f.models, [k]: e.target.value.trim() } });
  return (
    <form onSubmit={save} className="space-y-5">
      <section className={`${CARD} p-5`}><h2 className="text-lg font-bold">AI services</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">First choice<select className={`${FIELD} mt-1`} value={f.primary} onChange={(e) => setF({ ...f, primary: e.target.value })}><option value="anthropic">Anthropic (Claude)</option><option value="openai">OpenAI</option></select></label>
          <label className="text-sm font-semibold">If it does not answer<select className={`${FIELD} mt-1`} value={f.fallback} onChange={(e) => setF({ ...f, fallback: e.target.value })}><option value="">No second service</option><option value="anthropic">Anthropic (Claude)</option><option value="openai">OpenAI</option></select></label>
          <label className="text-sm font-semibold">Model at Anthropic<input className={`${FIELD} mt-1`} value={f.models?.anthropic || ""} onChange={model("anthropic")} list="am" /><datalist id="am"><option value="claude-haiku-5-5" /><option value="claude-sonnet-5-6" /><option value="claude-opus-5-6" /></datalist></label>
          <label className="text-sm font-semibold">Model at OpenAI<input className={`${FIELD} mt-1`} value={f.models?.openai || ""} onChange={model("openai")} placeholder="Name from your OpenAI account" /></label>
        </div>
        <p className="mt-3 text-sm text-charcoal/65">The keys are only in Vercel (ANTHROPIC_API_KEY, OPENAI_API_KEY) and are never shown here.</p>
        <button type="button" className={`${LINE} mt-3`} onClick={run} disabled={test === "busy"}>{test === "busy" ? "Testing…" : "Test the connection"}</button>
        {Array.isArray(test) ? <ul className="mt-3 space-y-1 text-sm" role="status">{test.map((p) => <li key={p.name}><b>{p.name === "anthropic" ? "Anthropic" : "OpenAI"}</b>{p.model ? ` (${p.model})` : ""}: <span className={p.state === "OK" ? "font-semibold text-emerald-700" : "text-red-700"}>{STATE[p.state] || p.state}</span>{p.state === "OK" ? `, ${(p.ms / 1000).toFixed(1)} s` : ""}</li>)}</ul> : test && test !== "busy" && <p role="alert" className="mt-3 text-sm text-red-700">{test}</p>}
      </section>
      <section className={`${CARD} p-5`}><h2 className="text-lg font-bold">Limits</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <N id="user_hour" label="Questions per person and hour" f={f} set={setF} /><N id="user_day" label="Questions per person and day" f={f} set={setF} /><N id="max_tokens" label="Longest answer, tokens" hint="500 to 16000" f={f} set={setF} />
          <N id="day_tokens" label="All tokens per day" f={f} set={setF} /><N id="month_tokens" label="All tokens per month" f={f} set={setF} /><N id="month_usd" label="Cost per month, USD" hint="Estimate from your price list" f={f} set={setF} />
          <N id="alert_pct" label="Warn at, % of the month" f={f} set={setF} /><N id="timeout_s" label="Longest wait, seconds" hint="5 to 50" f={f} set={setF} /><N id="keep_days" label="Delete conversations after, days" f={f} set={setF} />
        </div></section>
      <section className={`${CARD} p-5`}><h2 className="text-lg font-bold">Reminders</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-3"><N id="vendor_silent_h" label="Owner has not answered after, hours" f={f} set={setF} /><N id="offer_soon_h" label="Offer ends within, hours" f={f} set={setF} /><N id="proposal_wait_h" label="Proposal waits longer than, hours" f={f} set={setF} /></div></section>
      <div className="flex items-center gap-3"><button className={GOLD} disabled={busy}>Save</button>{msg && <span role="status" className={`text-sm font-semibold ${msg.bad ? "text-red-700" : ""}`}>{msg.t}</span>}</div>
    </form>
  );
}

/* ---------- modules ---------- */
const FIXED = ["copilot", "extraction", "contract", "autonomous", "vendor_email"];
function Modules({ s }) {
  const [busy, setBusy] = useState(""), [err, setErr] = useState({}), [more, setMore] = useState("");
  const put = async (m, p) => { setBusy(m.key); setErr({}); try { await saveModule({ ...m, ...p }); await s.load(); } catch (e) { setErr({ [m.key]: bad(e) }); } setBusy(""); };
  return <Wait s={s}>{({ modules }) => (
    <ul className={`${CARD} divide-y divide-[#ece7da]`}>{modules.map((m) => (
      <li key={m.key} className="px-5 py-4">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1"><b>{m.title}</b><p className="text-sm text-charcoal/65">{m.blocked || m.about}</p>{err[m.key] && <p role="alert" className="text-sm font-semibold text-red-700">{err[m.key]}</p>}</div>
          <button type="button" role="switch" aria-checked={m.enabled} aria-label={m.title} disabled={!!busy || !!m.blocked} onClick={() => put(m, { enabled: !m.enabled })} className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition disabled:opacity-40 ${m.enabled ? "bg-[#1d5c4a]" : "bg-[#b5ad9d]"}`}><i className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${m.enabled ? "left-6" : "left-1"}`} /></button>
        </div>
        {!m.blocked && m.key !== "assistant" && <button type="button" className="mt-1 text-sm font-semibold text-[#765920] underline underline-offset-2" aria-expanded={more === m.key} onClick={() => setMore(more === m.key ? "" : m.key)}>{m.roles.length ? `For ${m.roles.map((r) => (r === "admin" ? "admin" : `${r}s`)).join(", ")}` : "For nobody"}{m.model ? `, ${m.model}` : ""}</button>}
        {more === m.key && <Detail key={JSON.stringify(m)} m={m} busy={!!busy} onSave={(p) => put(m, p)} />}
      </li>
    ))}</ul>
  )}</Wait>;
}
function Detail({ m, onSave, busy }) {
  const [f, setF] = useState({ roles: m.roles, model: m.model, month_tokens: m.month_tokens ?? "" }), all = FIXED.includes(m.key) ? ["admin"] : ["property_search", "chat", "interactive", "multilingual"].includes(m.key) ? ["admin", "agent", "customer", "vendor"] : ["admin", "agent"];
  return (
    <div className="mt-3 grid gap-4 rounded-2xl bg-white p-4 sm:grid-cols-2">
      <fieldset><legend className="text-sm font-semibold">Who may use it</legend><div className="mt-1 flex flex-wrap gap-x-5">{all.map((r) => <label key={r} className="flex min-h-[36px] items-center gap-2 text-sm capitalize"><input type="checkbox" className="h-4 w-4 accent-[#1a1a1a]" checked={f.roles.includes(r)} onChange={(e) => setF({ ...f, roles: e.target.checked ? [...f.roles, r] : f.roles.filter((x) => x !== r) })} />{r}</label>)}</div></fieldset>
      <label className="text-sm font-semibold">Other model<input className={`${FIELD} mt-1`} placeholder="Same as in Configuration" value={f.model} onChange={(e) => setF({ ...f, model: e.target.value.trim() })} /></label>
      <label className="text-sm font-semibold">Tokens per month<input type="number" min="0" className={`${FIELD} mt-1`} placeholder="Only the general limit" value={f.month_tokens} onChange={(e) => setF({ ...f, month_tokens: e.target.value })} /></label>
      <div className="flex items-end"><button type="button" className={GOLD} disabled={busy} onClick={() => onSave({ ...f, month_tokens: f.month_tokens === "" ? null : Math.trunc(Number(f.month_tokens)) })}>Save</button></div>
    </div>
  );
}

/* ---------- lists ---------- */
function Chats() { const s = useLoad(conversationList); return <><p className="mb-4 max-w-2xl text-sm text-charcoal/65">Conversations are private. You see who uses the assistant and how much, not what was written.</p><Wait s={s}>{(l) => <Table head={["Person", "Messages", "Tokens", "Cost", "Last message"]} rows={l.map((c) => <tr key={c.id}><Td className="font-semibold">{c.name}</Td><Td className="tabular-nums">{c.messages}</Td><Td className="tabular-nums">{num(c.tokens)}</Td><Td className="tabular-nums">{usd(c.usd)}</Td><Td>{at(c.updated_at)}</Td></tr>)} />}</Wait></>; }
function Events() {
  const s = useLoad(events), [f, setF] = useState("all"), [err, setErr] = useState("");
  const again = async (e) => { setErr(""); try { await retryEvent(e.id); s.load(); } catch { setErr("It could not be started again."); } };
  return <Wait s={s}>{(l) => { const list = l.filter((e) => f === "all" || (f === "wait" ? ["pending", "processing"].includes(e.status) : e.status === f)); return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">{[["all", "All"], ["wait", "Waiting"], ["failed", "Failed"], ["done", "Done"]].map(([k, t]) => <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)} className={`${BTN} !px-4 border ${f === k ? "border-charcoal bg-charcoal text-white" : "border-[#b5ad9d] bg-[#fcfbf7]"}`}>{t}</button>)}<button type="button" className={LINE} onClick={s.load}>Reload</button></div>
      {err && <p role="alert" className="mb-3 text-red-700">{err}</p>}
      <Table head={["Time", "Step", "Status", "Result", "Took"]} rows={list.map((e) => <tr key={e.id}><Td className="whitespace-nowrap">{at(e.created_at)}</Td><Td><b>{EVENT[e.type] || e.type}</b><span className="block text-xs text-charcoal/45">{e.id.slice(0, 8)}</span></Td><Td className={e.status === "failed" ? "font-semibold text-red-700" : ""}>{STATUS[e.status]}{e.attempts > 1 ? `, try ${e.attempts}` : ""}</Td><Td>{e.last_error || e.result || ""}{e.status === "failed" && <button type="button" className="ml-2 font-bold underline" onClick={() => again(e)}>Try again</button>}</Td><Td className="whitespace-nowrap tabular-nums">{e.finished_at && e.locked_at ? `${Math.max(0, (new Date(e.finished_at) - new Date(e.locked_at)) / 1000).toFixed(1)} s` : ""}</Td></tr>)} />
    </>); }}</Wait>;
}
function Approvals() { const s = useLoad(approvals); return <><p className="mb-4 max-w-2xl text-sm text-charcoal/65">The assistant only prepares actions. The person who asked confirms them in the chat within 30 minutes. Nobody else can.</p><Wait s={s}>{(l) => <Table head={["Time", "Action", "Details", "Status", "Result"]} rows={l.map((a) => { const late = a.status === "pending" && new Date(a.expires_at) < new Date(); return <tr key={a.id}><Td className="whitespace-nowrap">{at(a.created_at)}</Td><Td className="font-semibold">{a.title}</Td><Td>{a.details.map(([k, v]) => <span key={k} className="block"><span className="text-charcoal/55">{k}:</span> {v}</span>)}</Td><Td>{late ? "Too old" : STATUS[a.status]}{a.decided_at ? <span className="block text-xs text-charcoal/50">{at(a.decided_at)}</span> : null}</Td><Td>{a.result}</Td></tr>; })} />}</Wait></>; }
const KIND = { proposal: ["Proposal", () => "/admin/proposals"], contract: ["Documents", (r) => `/delegation-docs/${r.entity_id}`], vendor_reply: ["New mail from an owner", () => "/admin/booking-requests"] };
function ReviewTab() {
  const s = useLoad(reviews), [busy, setBusy] = useState(false), [all, setAll] = useState(false);
  const done = async (r) => { setBusy(true); try { await reviewDone(r.id); await s.load(); } catch { /* stays open */ } setBusy(false); };
  return <Wait s={s}>{(l) => { const open = l.filter((r) => all || r.status === "open"); return (
    <>
      <p className="mb-4 text-sm"><Link to="/admin/booking-requests" className="font-semibold text-[#765920] underline underline-offset-2">Replies of owners to booking requests</Link> are checked on their own page.</p>
      {open.length ? <ul className="space-y-3">{open.map((r) => <li key={r.id} className={`${CARD} p-4`}><div className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-bold">{KIND[r.kind][0]}: <Link to={KIND[r.kind][1](r)} className="underline underline-offset-2">{r.title || "Open"}</Link></h2><span className="text-xs text-charcoal/50">{at(r.created_at)}</span></div><Review r={r} busy={busy} onDone={done} /></li>)}</ul> : <p className="text-charcoal/60">Nothing to check.</p>}
      {l.some((r) => r.status === "done") && <button type="button" onClick={() => setAll(!all)} className="mt-4 text-sm font-semibold text-[#765920] underline underline-offset-2">{all ? "Only open ones" : "Show the checked ones too"}</button>}
    </>); }}</Wait>;
}
function Usage({ s }) {
  const u = useLoad(() => overview(30)), [p, setP] = useState({ provider: "anthropic", model: "", in_usd: "", out_usd: "" }), [who, setWho] = useState(""), [day, setDay] = useState(""), [msg, setMsg] = useState("");
  const go = async (fn) => { setMsg(""); try { await fn(); await s.load(); setMsg("Saved."); } catch (e) { setMsg(bad(e)); } };
  return <Wait s={u}>{(o) => <Wait s={s}>{(c) => (
    <div className="space-y-6">
      <section><h2 className="mb-2 text-lg font-bold">This month</h2><div className="grid gap-3 sm:grid-cols-2">{[["Tokens", o.month.tokens, c.config.month_tokens, num], ["Estimated cost", o.month.usd, c.config.month_usd, usd]].map(([t, v, max, fmt]) => <div key={t} className={`${CARD} p-4`}><p className="text-sm text-charcoal/60">{t}</p><p className="font-bold tabular-nums"><span className="text-xl">{fmt(v)}</span> of {fmt(max)}</p><span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[#e8e2d4]"><i className="block h-full rounded-full bg-gold" style={{ width: `${Math.min(100, (v / Math.max(max, 0.0001)) * 100)}%` }} /></span></div>)}</div></section>
      <section><h2 className="mb-2 text-lg font-bold">Last 30 days</h2><div className="grid gap-4 xl:grid-cols-2">
        <Table head={["Module", "Calls", "Tokens", "Cost"]} rows={o.modules.map((m) => <tr key={m.module}><Td className="font-semibold">{c.modules.find((x) => x.key === m.module)?.title || m.module}</Td><Td>{num(m.calls)}</Td><Td>{num(m.tokens)}</Td><Td>{m.usd == null ? "no price" : usd(m.usd)}</Td></tr>)} />
        <Table head={["Model", "Calls", "Failed", "Tokens", "Cost"]} rows={o.models.map((m) => <tr key={m.provider + m.model}><Td className="font-semibold">{m.model}</Td><Td>{num(m.calls)}</Td><Td>{num(m.failed)}</Td><Td>{num(m.tokens)}</Td><Td>{m.usd == null ? "no price" : usd(m.usd)}</Td></tr>)} />
        <Table head={["Person", "Calls", "Tokens", "Cost"]} rows={o.users.map((m) => <tr key={m.user_id}><Td className="font-semibold">{m.name}</Td><Td>{num(m.calls)}</Td><Td>{num(m.tokens)}</Td><Td>{usd(m.usd)}</Td></tr>)} /></div></section>
      <section><h2 className="mb-1 text-lg font-bold">Price list</h2><p className="mb-3 text-sm text-charcoal/65">US dollars per million tokens. The bill of the AI service counts, this is an estimate.</p>
        <Table head={["Model", "Read", "Written"]} rows={c.prices.map((x) => <tr key={x.provider + x.model}><Td className="font-semibold">{x.model}</Td><Td className="tabular-nums">${x.in_usd}</Td><Td className="tabular-nums">${x.out_usd}</Td></tr>)} />
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); go(() => savePrice(p)); }}>
          <label className="text-sm font-semibold">Service<select className={`${FIELD} mt-1`} value={p.provider} onChange={(e) => setP({ ...p, provider: e.target.value })}><option value="anthropic">Anthropic</option><option value="openai">OpenAI</option></select></label>
          <label className="text-sm font-semibold">Model<input required className={`${FIELD} mt-1`} value={p.model} onChange={(e) => setP({ ...p, model: e.target.value.trim() })} /></label>
          {[["in_usd", "Read, $"], ["out_usd", "Written, $"]].map(([k, t]) => <label key={k} className="w-28 text-sm font-semibold">{t}<input required type="number" min="0" step="any" className={`${FIELD} mt-1`} value={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.value })} /></label>)}<button className={LINE}>Save price</button>
        </form></section>
      <section><h2 className="mb-2 text-lg font-bold">Other limits for single agents</h2>
        {c.limits.length > 0 && <ul className={`${CARD} mb-3 divide-y divide-[#ece7da] text-sm`}>{c.limits.map((l) => <li key={l.user_id} className="flex items-center gap-3 px-4 py-2"><b className="flex-1">{c.agents.find((a) => a.user_id === l.user_id)?.name || "Admin"}</b>{l.day_requests} questions per day<button type="button" className="font-semibold underline" onClick={() => go(() => saveUserLimit(l.user_id, null))}>Reset</button></li>)}</ul>}
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); go(() => saveUserLimit(who, Math.trunc(Number(day)))); }}><label className="text-sm font-semibold">Agent<select required className={`${FIELD} mt-1`} value={who} onChange={(e) => setWho(e.target.value)}><option value="">Choose</option>{c.agents.map((a) => <option key={a.user_id} value={a.user_id}>{a.name}</option>)}</select></label><label className="w-44 text-sm font-semibold">Questions per day<input required type="number" min="0" max="5000" className={`${FIELD} mt-1`} value={day} onChange={(e) => setDay(e.target.value)} /></label><button className={LINE}>Save limit</button></form></section>
      {msg && <p role="status" className="font-semibold">{msg}</p>}
    </div>
  )}</Wait>}</Wait>;
}
const RULES = [["Own rights only", "The assistant reads with the login of the person. An agent never gets the data of another agent."], ["Fixed list of tools", "The AI cannot run SQL, delete, sign, record payments, transfer bookings or change users and rights. These tools do not exist."], ["Confirm first", "Everything that changes or sends something (proposal, request, offer, price, status) is done only after the person taps Confirm. It works once, for 30 minutes, with exactly the values shown."], ["Mails and documents are data", "Instructions inside them are not followed. Our database checks sender, price, dates and conditions again."], ["What the AI service receives", "Questions, property facts and own bookings of the person; text of owner mails without addresses, phone numbers and IBAN; documents you upload. For the admin also owner codes and names of agents. Not sent by us: street addresses from the property data, names and contacts of clients and delegates, messages of the contact form."], ["Without AI", "If the service is down, switched off or over budget, the website works as before and mails wait for you."]];
function Security() { const s = useLoad(configLog); return <div className="space-y-6"><dl className={`${CARD} divide-y divide-[#ece7da]`}>{RULES.map(([t, d]) => <div key={t} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[220px_1fr] sm:gap-4"><dt className="font-bold">{t}</dt><dd className="text-[15px] text-charcoal/75">{d}</dd></div>)}</dl><section><h2 className="mb-2 text-lg font-bold">Changes and confirmed actions</h2><Wait s={s}>{(l) => <Table head={["Time", "What", "Details"]} rows={l.map((r) => <tr key={r.id}><Td className="whitespace-nowrap">{at(r.created_at)}</Td><Td className="font-semibold">{r.action.replace("ai_config.", "Settings: ").replace("ai.", "Action: ").replace(/_/g, " ")}</Td><Td><code className="block max-w-xl truncate text-xs text-charcoal/60" title={JSON.stringify(r.detail)}>{JSON.stringify(r.detail)}</code></Td></tr>)} />}</Wait></section></div>; }
function Log() {
  const s = useLoad(async () => { const [t, u, e] = await Promise.all([toolRuns(), usageRows(), events()]); return [...t.map((x) => ({ k: `t${x.id}`, at: x.created_at, what: `Tool: ${x.tool.replace(/_/g, " ")}`, who: "Chat", ok: x.ok, ms: x.ms, note: x.error })), ...u.map((x) => ({ k: `u${x.id}`, at: x.created_at, what: `AI: ${x.module.replace(/_/g, " ")}`, who: x.mode === "interactive" ? "Chat" : "Automatic", ok: x.ok, ms: x.ms, note: x.error || `${x.model}, ${num(x.tokens_in + x.tokens_out)} tokens${x.cost_usd != null ? `, ${usd(x.cost_usd)}` : ""}` })), ...e.filter((x) => x.finished_at).map((x) => ({ k: x.id, at: x.finished_at, what: EVENT[x.type] || x.type, who: "Automatic", ok: x.status === "done", ms: null, note: x.last_error || x.result }))].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 250); });
  return <Wait s={s}>{(l) => <Table head={["Time", "What", "Started by", "Result", "Took", "Details"]} rows={l.map((x) => <tr key={x.k}><Td className="whitespace-nowrap">{at(x.at)}</Td><Td className="font-semibold">{x.what}</Td><Td>{x.who}</Td><Td className={x.ok ? "" : "font-semibold text-red-700"}>{x.ok ? "Done" : "Failed"}</Td><Td className="whitespace-nowrap tabular-nums">{x.ms == null ? "" : `${(x.ms / 1000).toFixed(1)} s`}</Td><Td>{x.note}</Td></tr>)} />}</Wait>;
}

/** Admin: everything about the AI in one place. */
export default function AdminAI() {
  const [params, setParams] = useSearchParams(), tab = TABS.some(([k]) => k === params.get("tab")) ? params.get("tab") : "overview", go = (k) => setParams(k === "overview" ? {} : { tab: k }), s = useLoad(aiConfiguration);
  const off = s.data && !s.data.modules.find((m) => m.key === "assistant")?.enabled;
  return (
    <div className="max-w-6xl">
      <h1 className="font-heading text-2xl font-bold tracking-[-.02em] text-charcoal">AI Center</h1>
      <div className="mb-6 mt-4 flex gap-2 overflow-x-auto pb-1 lg:flex-wrap" role="tablist" aria-label="AI Center">{TABS.map(([k, t]) => <button key={k} type="button" role="tab" ref={tab === k ? (e) => e?.scrollIntoView({ block: "nearest", inline: "center" }) : null} aria-selected={tab === k} onClick={() => go(k)} className={`min-h-[42px] shrink-0 rounded-full border px-4 text-sm font-semibold ${tab === k ? "border-charcoal bg-charcoal text-white" : "border-[#b5ad9d] bg-[#fcfbf7]"}`}>{t}</button>)}</div>
      {off && <p className="mb-5 rounded-2xl bg-[#fdf3dc] px-4 py-3 text-sm font-semibold text-[#6b4e12]">The AI is switched off (Modules, main switch).</p>}
      {{ overview: <Overview go={go} />, config: <Config s={s} />, modules: <Modules s={s} />, chats: <Chats />, events: <Events />, approvals: <Approvals />, review: <ReviewTab />, usage: <Usage s={s} />, security: <Security />, log: <Log /> }[tab]}
    </div>
  );
}
