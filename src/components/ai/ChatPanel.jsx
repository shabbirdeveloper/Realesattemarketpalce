import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowUp, ArrowUpRight, Check, Copy, Download, History, Loader2, Maximize2, Mic, Minimize2, Minus, Paperclip, RotateCcw, Search, Square, SquarePen, Trash2, Volume2, VolumeX, X } from "lucide-react";
import { chat, conversation as openConversation, conversations, deleteConversation, dismissAlert, readDocument, rejectAction, searchConversations } from "../../services/ai.js";
import { wakeWorker } from "../../services/bookingRequests.js";
import { useProperties, patchProperty, updatePropertyFlag } from "../../hooks/useProperties.js";
import { imgUrl } from "../../utils/media.js";
import { cdn } from "../../config/cloudinary.js";
import { chf, rentOf, sizeCode, townOf } from "../../utils/homes.js";
import AiMark from "./AiMark.jsx";
import RichText from "./RichText.jsx";
import FileCard, { saveCsv, tableOf } from "./FileCard.jsx";
import { VISITOR, suggestions } from "./suggest.js";
import { LANGS, canSpeak, savedLang, unlockSpeech, useListening, useSpeaking } from "./voice.js";

const ICON = "grid h-9 w-9 shrink-0 place-items-center rounded-full text-charcoal/70 transition hover:bg-[#efece5] hover:text-charcoal";
const CHIP = "rounded-full border border-[#b5ad9d] bg-white px-3.5 py-2 text-left text-sm font-semibold transition hover:border-charcoal disabled:opacity-50";
const NOTE = "rounded-2xl border border-[#e0dbd0] bg-white p-3.5";
let n = 0; const key = () => `k${++n}`;

/** Photos of one property. The full address is added here for the admin; the AI service never gets it. */
function Photos({ set, admin }) {
  const { properties } = useProperties(), p = properties.find((x) => x.id === set.id), [all, setAll] = useState(false), list = all ? set.photos : set.photos.slice(0, 6);
  return (
    <figure className="space-y-2">
      <div className="grid grid-cols-3 gap-1.5">{list.map((x, i) => <Link key={x.url + i} to={p ? `/property/${p.slug}` : "#"} className={i === 0 ? "col-span-3" : ""}><img src={cdn(x.url, i === 0 ? 900 : 300)} alt={x.label || `Photo ${i + 1}`} loading="lazy" className={`w-full rounded-xl object-cover ${i === 0 ? "h-[190px]" : "h-[84px]"}`} /></Link>)}</div>
      <figcaption className="flex flex-wrap justify-between gap-x-3 text-[13px] text-charcoal/60">{admin && p?.address ? <span>{p.address}</span> : <span />}{set.photos.length > 6 && <button type="button" onClick={() => setAll(!all)} className="font-semibold text-[#765920] underline underline-offset-2">{all ? "Fewer photos" : `All ${set.photos.length} photos`}</button>}</figcaption>
    </figure>
  );
}

/** Property cards: always our own data, never what the AI wrote. */
function Cards({ ids: all, role, start }) {
  const admin = role === "admin", files = all.filter((x) => x?.file?.ids?.length);
  const sets = all.filter((x) => x?.photos?.length), ids = all.filter((x) => typeof x === "string" && !sets.some((s) => s.id === x));
  return <>{files.map((x, i) => <FileCard key={`${x.file.kind}${x.file.ids[0]}${x.file.ids.length}${i}`} f={x.file} start={start} role={role} />)}{sets.map((s) => <Photos key={s.id} set={s} admin={admin} />)}{ids.length > 0 && <CardRow ids={ids} />}</>;
}
function CardRow({ ids }) {
  const { properties, loading } = useProperties(), list = ids.map((id) => properties.find((p) => p.id === id)).filter(Boolean);
  if (!list.length) return loading ? <p className="text-sm text-charcoal/50">Loading the properties…</p> : null;
  return (
    <ul className="-mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1.5">
      {list.map((p) => (
        <li key={p.id} className="w-[176px] shrink-0 snap-start">
          <Link to={`/property/${p.slug}`} className="block overflow-hidden rounded-2xl border border-[#e0dbd0] bg-white transition hover:border-charcoal">
            {p.gallery?.[0] ? <img src={imgUrl(p.gallery[0], 400)} alt="" loading="lazy" className="h-[104px] w-full object-cover" /> : <span className="block h-[104px] bg-[#e7e2d7]" />}
            <span className="block p-2.5"><b className="block truncate text-[14.5px]">{p.title}</b><span className="block truncate text-[13px] text-charcoal/60">{[sizeCode(p), townOf(p)].filter(Boolean).join(" · ")}</span><span className="mt-0.5 block text-[14px] font-bold">{rentOf(p) ? chf(rentOf(p)) : "On request"}</span></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ConfirmCard({ c, busy, onYes, onNo }) {
  const [state, setState] = useState(c.state || "pending"), late = new Date(c.expires) < new Date(), open = state === "pending" && !late;
  useEffect(() => setState(c.state || "pending"), [c.state]);
  const label = { executed: "Done", approved: "Done", rejected: "Not done", failed: "It did not work", expired: "No longer valid" }[state === "pending" && late ? "expired" : state];
  return (
    <section className="rounded-2xl border-2 border-gold bg-white p-4" aria-label={c.title}>
      <h3 className="font-bold">{c.title}</h3>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">{c.details.map(([k, v]) => [<dt key={k} className="text-charcoal/60">{k}</dt>, <dd key={`${k}v`} className="font-medium">{v}</dd>])}</dl>
      {open ? <div className="mt-3 flex gap-2"><button type="button" disabled={busy} onClick={() => { setState("approved"); onYes(c.id); }} className="min-h-[42px] rounded-full bg-gold px-5 text-sm font-bold transition hover:bg-[#c7a25c] disabled:opacity-50">Confirm</button><button type="button" disabled={busy} onClick={() => { setState("rejected"); onNo(c.id); }} className="min-h-[42px] rounded-full border border-[#b5ad9d] px-5 text-sm font-semibold hover:border-charcoal">Cancel</button></div>
        : <p className="mt-3 text-sm font-semibold text-charcoal/60">{label}</p>}
    </section>
  );
}

/** Values read from a document; opening the form is the check, saving there is the decision. */
function Found({ list, onUse }) {
  return (
    <ul className="space-y-2">
      {list.map((p, i) => (
        <li key={i} className={NOTE}>
          <b>{p.title || p.address || `Property ${i + 1}`}</b>
          <p className="text-sm text-charcoal/65">{[p.propertyType, p.location, p.bedrooms !== "" && `${p.bedrooms} bedrooms`, p.bathrooms !== "" && `${p.bathrooms} bathrooms`, p.numericPrice !== "" && chf(p.numericPrice)].filter(Boolean).join(" · ") || "Little was readable"}</p>
          {p.unclear.length > 0 && <p className="mt-1 text-sm text-[#6b4e12]">Please check: {p.unclear.join("; ")}</p>}
          <button type="button" onClick={() => onUse(p)} className={`${CHIP} mt-2`}>Check in the property form</button>
        </li>
      ))}
    </ul>
  );
}

function HistoryView({ onOpen, onGone, current }) {
  const [rows, setRows] = useState(null), [find, setFind] = useState(""), [hits, setHits] = useState(null), [err, setErr] = useState("");
  useEffect(() => { conversations().then(setRows).catch(() => { setRows([]); setErr("The conversations could not be loaded."); }); }, []);
  useEffect(() => { if (!find.trim()) { setHits(null); return undefined; } const t = setTimeout(() => searchConversations(find).then(setHits).catch(() => setHits(null)), 350); return () => clearTimeout(t); }, [find]);
  const q = find.trim().toLowerCase(), list = (rows || []).filter((r) => !q || r.title.toLowerCase().includes(q) || hits?.has(r.id));
  const remove = async (r) => { if (!window.confirm(`Delete "${r.title}"?`)) return; try { await deleteConversation(r.id); setRows((x) => x.filter((y) => y.id !== r.id)); if (r.id === current) onGone(); } catch { setErr("It could not be deleted."); } };
  return (
    <div className="flex min-h-0 flex-1 flex-col p-4">
      <label className="flex items-center gap-2 rounded-full border border-[#d8d2c4] bg-white px-4"><Search className="h-4 w-4 shrink-0 text-charcoal/50" /><input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search your conversations" aria-label="Search your conversations" className="min-h-[44px] w-full bg-transparent text-[15px] outline-none" /></label>
      {err && <p role="alert" className="mt-3 text-sm text-red-700">{err}</p>}
      {!rows ? <p className="mt-6 text-sm text-charcoal/50">Loading…</p> : !list.length ? <p className="mt-6 text-sm text-charcoal/60">{q ? "Nothing found." : "No conversations yet."}</p> : (
        <ul className="mt-3 min-h-0 flex-1 divide-y divide-[#e8e2d4] overflow-y-auto">{list.map((r) => (
          <li key={r.id} className="flex items-center gap-1"><button type="button" onClick={() => onOpen(r.id)} className="min-w-0 flex-1 rounded-xl px-2 py-2.5 text-left hover:bg-[#efece5]"><span className={`block truncate ${r.id === current ? "font-bold" : "font-medium"}`}>{r.title}</span><span className="text-[13px] text-charcoal/50">{new Date(r.updated_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span></button><button type="button" aria-label={`Delete ${r.title}`} onClick={() => remove(r)} className={ICON}><Trash2 className="h-4 w-4" /></button></li>
        ))}</ul>
      )}
    </div>
  );
}

export default function ChatPanel({ open, place, uid, state, page, onHide, onChange }) {
  const navigate = useNavigate(), store = `rb_ai_conv_${uid}`;
  const [msgs, setMsgs] = useState([]), [conv, setConv] = useState(null), [text, setText] = useState(""), [busy, setBusy] = useState(""), [view, setView] = useState("chat"), [wide, setWide] = useState(false), [copied, setCopied] = useState("");
  const stop = useRef(null), list = useRef(null), box = useRef(null), panel = useRef(null), file = useRef(null), stick = useRef(true);
  const voice = useSpeaking(), [lang, setLang] = useState(savedLang);
  const ear = useListening({ onText: setText, onDone: (words) => { setText(""); if (words) ask(words, true); } });
  const modules = state?.modules || [], role = state?.role, free = modules.includes("interactive"), tips = useMemo(() => suggestions({ role, modules, page }), [role, modules.join(), page?.type, page?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!open) { voice.stop(); ear.stop(false); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = useCallback(async (id) => {
    setView("chat"); setConv(id); setMsgs([]); setBusy("Loading the conversation…"); stick.current = true;
    try { setMsgs(await openConversation(id)); } catch { setConv(null); } setBusy("");
  }, []);
  useEffect(() => { // go on where the person stopped, also on another device; "New conversation" starts fresh
    let id = null, gone = false; try { id = uid && localStorage.getItem(store); } catch { /* off */ }
    if (id && id !== "new") show(id); else if (uid && !id) conversations().then((l) => { if (!gone && l[0] && Date.now() - new Date(l[0].updated_at) < 7 * 864e5) show(l[0].id); }).catch(() => {});
    return () => { gone = true; stop.current?.abort(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { if (conv) localStorage.setItem(store, conv); } catch { /* off */ } }, [conv, store]);
  useEffect(() => { if (open && view === "chat" && window.matchMedia("(min-width: 768px)").matches) box.current?.focus(); }, [open, view]);
  useEffect(() => { const l = list.current; if (l && stick.current) l.scrollTop = msgs.length ? l.scrollHeight : 0; }, [msgs, busy, open, view]);
  useEffect(() => { const b = box.current; if (b) { b.style.height = "auto"; b.style.height = `${Math.min(140, b.scrollHeight)}px`; } }, [text]);

  const fresh = () => { stop.current?.abort(); voice.stop(); ear.stop(false); try { localStorage.setItem(store, "new"); } catch { /* off */ } setMsgs([]); setConv(null); setBusy(""); setView("chat"); setText(""); };
  const run = async (body, asked, aloud = false) => {
    if (busy) return;
    voice.stop(); ear.clear(); let full = "";
    const id = key(), c = new AbortController(); stop.current = c; stick.current = true;
    let later = null; // on a phone the chat covers the page: step aside when the answer is finished
    const put = (f) => setMsgs((m) => m.map((x) => (x.key === id ? { ...x, ...f(x) } : x)));
    setMsgs((m) => [...m, ...(asked ? [{ key: key(), role: "user", text: asked }] : []), { key: id, role: "assistant", text: "", cards: [], again: body.action === "confirm" ? null : { body, asked } }]); setBusy("Thinking…");
    await chat({ ...body, conversation: conv, page }, (e) => {
      if (e.event === "start") setConv(e.conversation);
      else if (e.event === "text") { full += e.t; setBusy(" "); put((x) => ({ text: x.text + e.t })); }
      else if (e.event === "tool") setBusy(`${e.t}…`);
      else if (e.event === "cards") put((x) => ({ cards: e.ids, start: x.start || !!e.start }));
      else if (e.event === "confirm") put(() => ({ confirm: { id: e.id, title: e.title, details: e.details, expires: e.expires, state: "pending" } }));
      else if (e.event === "go") { const safe = /^\/(?!\/|api)[\w\-/.%?=&+]*$/.test(e.path); if (e.path === "smart-finder") later = finder; else if (safe && document.querySelector('[aria-label="Editing this property"]')) put(() => ({ go: { ...e, wait: true } })); else if (safe) { navigate(e.path); put(() => ({ go: e })); if (!window.matchMedia("(min-width: 768px)").matches) later = onHide; } }
      else if (e.event === "done") { if (e.patch) { const { id: pid, ...rest } = e.patch; patchProperty(pid, rest); } if (e.flag) updatePropertyFlag(e.flag.id, { status: e.flag.status }); if (e.wake) wakeWorker(); if (e.basket) window.dispatchEvent(new Event("basket-changed")); if (body.action === "confirm") setMsgs((m) => m.map((x) => (x.confirm?.id === body.approval ? { ...x, confirm: { ...x.confirm, state: e.ok ? "executed" : "failed" } } : x))); }
      else if (e.event === "error") put(() => ({ error: e.message, code: e.code }));
    }, c.signal);
    if (c.signal.aborted) put((x) => ({ stopped: true, text: x.text }));
    if (stop.current === c) { stop.current = null; setBusy(""); }
    if (aloud && full.trim() && !c.signal.aborted) voice.say(id, full);
    onChange?.();
    // a long answer: show its beginning, not its end
    setTimeout(() => { const l = list.current, q = [...(l?.querySelectorAll("[data-q]") || [])].at(-1); if (q && stick.current && l.scrollHeight - q.offsetTop > l.clientHeight) { stick.current = false; l.scrollTo({ top: q.offsetTop - l.offsetTop - 12, behavior: "smooth" }); } }, 60);
    if (later && !c.signal.aborted && !aloud) setTimeout(later, 900);
  };
  const ask = (t, aloud = false) => { const v = t.trim(); if (!v) return; setText(""); run({ action: "ask", text: v }, v, aloud); };
  const listen = (l = lang) => { voice.stop(); unlockSpeech(); setText(""); ear.start(l); };
  const finder = () => { onHide(); if (/^\/(listings)?$/.test(window.location.pathname)) window.dispatchEvent(new Event("open-smart-finder")); else { try { sessionStorage.setItem("rb_open_finder", "1"); } catch { /* off */ } navigate("/listings"); } };
  const tap = (s) => (s.to ? navigate(s.to) : s.finder ? finder() : s.quick ? run({ action: "quick", key: s.quick }, s.label) : ask(s.ask));
  const retry = (m) => { setMsgs((x) => x.filter((y) => y.key !== m.key)); run(m.again.body); };
  const upload = async (f) => {
    if (!f) return; const id = key(); stick.current = true;
    setMsgs((m) => [...m, { key: key(), role: "user", text: `Read this document: ${f.name}` }, { key: id, role: "assistant", text: "", cards: [] }]); setBusy("Reading the document…");
    try { const found = await readDocument(f); setMsgs((m) => m.map((x) => (x.key === id ? { ...x, found, text: found.length ? `I found ${found.length === 1 ? "1 property" : `${found.length} properties`}. Nothing is saved: please check the values in the form.` : "I found no property in this document." } : x))); }
    catch (e) { setMsgs((m) => m.map((x) => (x.key === id ? { ...x, error: e.message } : x))); }
    setBusy(""); if (file.current) file.current.value = "";
  };
  const copy = async (m) => { try { await navigator.clipboard.writeText(m.text); setCopied(m.key); setTimeout(() => setCopied(""), 1500); } catch { /* not allowed */ } };
  const chips = (l) => <div className="flex flex-wrap gap-2">{l.map((s) => <button key={s.label} type="button" disabled={!!busy} className={CHIP} onClick={() => tap(s)}>{s.label}</button>)}</div>;
  const alerts = state?.alerts || [], last = msgs.at(-1), stuck = last?.error && ["NO_PROVIDER", "LIMIT_BUDGET", "AI", "MODULE_OFF"].includes(last.code);

  return (
    <section ref={panel} hidden={!open} className={`aipanel ${place} ${wide ? "aiwide" : ""}`} role="dialog" aria-label="Rebook AI" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onHide(); } }}>
      <header className="flex items-center gap-2.5 border-b border-[#e0dbd0] px-3 py-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-gold bg-charcoal text-[#e9cf98]"><AiMark size={21} /></span>
        <div className="min-w-0 flex-1"><h2 className="truncate font-heading text-[17px] font-bold leading-tight tracking-[-.02em]">Rebook AI</h2><p className="text-[12.5px] leading-tight text-charcoal/60">Your Intelligent Accommodation Assistant</p></div>
        <div className="-mr-1.5 flex">
          {uid && <><button type="button" className={ICON} aria-label="Conversations" title="Conversations" aria-pressed={view === "history"} onClick={() => setView(view === "history" ? "chat" : "history")}><History className="h-[18px] w-[18px]" /></button>
            <button type="button" className={ICON} aria-label="New conversation" title="New conversation" onClick={fresh}><SquarePen className="h-[18px] w-[18px]" /></button></>}
          <button type="button" className={`${ICON} !hidden md:!grid`} aria-label={wide ? "Smaller" : "Larger"} title={wide ? "Smaller" : "Larger"} onClick={() => setWide(!wide)}>{wide ? <Minimize2 className="h-[17px] w-[17px]" /> : <Maximize2 className="h-[17px] w-[17px]" />}</button>
          <button type="button" className={ICON} aria-label="Minimise" title="Minimise" onClick={onHide}><Minus className="h-5 w-5" /></button>
          <button type="button" className={ICON} aria-label="Close" title="Close" onClick={onHide}><X className="h-5 w-5" /></button>
        </div>
      </header>

      {view === "history" ? <HistoryView onOpen={show} onGone={fresh} current={conv} /> : (
        <>
          <div ref={list} onScroll={(e) => { const l = e.currentTarget; stick.current = l.scrollHeight - l.scrollTop - l.clientHeight < 60; }} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 text-[15px] leading-relaxed" aria-live="polite" aria-busy={!!busy}>
            {!msgs.length && !busy && (
              <div className="space-y-4">
                <div className="space-y-2"><p>Hello! I'm your Rebook AI Assistant. {uid ? "I can help you find accommodation, plan delegations, manage booking requests, and access relevant information." : "This platform is private. After signing in I can help you find accommodation and plan delegations."}</p><p>How can I assist you today?</p></div>
                {alerts.length > 0 && (
                  <div className="rounded-2xl bg-[#f3ead7] p-3.5"><h3 className="font-bold">Needs your attention</h3>
                    <ul className="mt-1 divide-y divide-[#e2d3b2]">{alerts.slice(0, 6).map((a) => <li key={a.id} className="flex items-start gap-1 py-2"><Link to={a.link || "#"} className="min-w-0 flex-1 text-sm hover:underline"><b className="block">{a.title}</b>{a.body}</Link><button type="button" aria-label={`Hide: ${a.title}`} onClick={() => dismissAlert(a.id).then(onChange).catch(() => {})} className="grid h-8 w-8 shrink-0 place-items-center rounded-full hover:bg-[#e2d3b2]"><X className="h-4 w-4" /></button></li>)}</ul>
                  </div>
                )}
                {uid ? chips(tips) : <div className="flex flex-wrap gap-2">{VISITOR.map(([t, to]) => <Link key={to} to={to} className={CHIP}>{t}</Link>)}</div>}
              </div>
            )}
            {msgs.map((m) => (m.role === "user"
              ? <div key={m.key} data-q className="flex justify-end"><p className="max-w-[86%] whitespace-pre-wrap break-words rounded-[20px] rounded-br-md bg-charcoal px-4 py-2.5 text-white">{m.text}</p></div>
              : (
                <div key={m.key} className="space-y-3">
                  {m.text && (m.failed ? <p className="text-charcoal/60">{m.text}</p> : <RichText text={m.text} />)}
                  {m.cards?.length > 0 && <Cards ids={m.cards} role={role} start={m.start} />}
                  {m.found?.length > 0 && <Found list={m.found} onUse={(p) => { onHide(); navigate("/admin/new", { state: { fill: p } }); }} />}
                  {m.go && <div><Link to={m.go.path} className="inline-flex items-center gap-2 rounded-full border border-[#b5ad9d] bg-white px-3.5 py-2 text-sm font-semibold hover:border-charcoal"><ArrowUpRight className="h-4 w-4" />{m.go.wait ? `Open ${m.go.name} (your changes are not saved yet)` : m.go.name}</Link></div>}
                  {m.confirm && <ConfirmCard c={m.confirm} busy={!!busy} onYes={(id) => run({ action: "confirm", approval: id })} onNo={(id) => rejectAction(id).catch(() => {})} />}
                  {m.stopped && <p className="text-sm text-charcoal/50">Stopped</p>}
                  {m.error && <div role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">{m.error}{m.again && !["NOT_ALLOWED", "LIMIT_HOUR", "LIMIT_DAY", "LIMIT_BUDGET", "MODULE_OFF", "NO_PROVIDER", "NO_SETUP"].includes(m.code) && <button type="button" onClick={() => retry(m)} disabled={!!busy} className="ml-2 inline-flex items-center gap-1 font-bold underline underline-offset-2"><RotateCcw className="h-3.5 w-3.5" />Try again</button>}</div>}
                  {m.text && !m.failed && !(busy && m === last) && <div className="-mt-1 flex gap-3"><button type="button" onClick={() => copy(m)} className="inline-flex items-center gap-1.5 rounded-full py-1 pr-2 text-[13px] font-semibold text-charcoal/50 hover:text-charcoal">{copied === m.key ? <><Check className="h-3.5 w-3.5" />Copied</> : <><Copy className="h-3.5 w-3.5" />Copy</>}</button>{tableOf(m.text) && <button type="button" onClick={() => saveCsv(tableOf(m.text), "table")} className="inline-flex items-center gap-1.5 rounded-full py-1 pr-2 text-[13px] font-semibold text-charcoal/50 hover:text-charcoal"><Download className="h-3.5 w-3.5" />Excel</button>}{canSpeak() && <button type="button" onClick={() => (voice.who === m.key ? voice.stop() : voice.say(m.key, m.text))} className={`inline-flex items-center gap-1.5 rounded-full py-1 pr-2 text-[13px] font-semibold ${voice.who === m.key ? "text-charcoal" : "text-charcoal/50 hover:text-charcoal"}`}>{voice.who === m.key ? <><VolumeX className="h-3.5 w-3.5" />Stop reading</> : <><Volume2 className="h-3.5 w-3.5" />Read aloud</>}</button>}</div>}
                </div>
              )))}
            {busy && busy !== " " && <p className="aityping flex items-center gap-2 text-sm text-charcoal/60" role="status"><span><i /><i /><i /></span>{busy}</p>}
            {stuck && !busy && chips(tips.filter((s) => s.quick || s.finder))}
          </div>

          {uid && (
            <form className="border-t border-[#e0dbd0] p-3" onSubmit={(e) => { e.preventDefault(); if (ear.on) ear.stop(); else if (!busy) ask(text); }}>
              {ear.on && (
                <div className="mb-2 flex items-center gap-3 rounded-2xl bg-[#f3ead7] px-3.5 py-2.5 text-sm" role="status">
                  <span className="aiear" aria-hidden="true"><i /><i /><i /><i /></span><b className="flex-1">Listening…</b>
                  <select aria-label="Language you speak" value={lang} onChange={(e) => { setLang(e.target.value); ear.saveLang(e.target.value); listen(e.target.value); }} className="rounded-full border border-[#cdb27a] bg-white py-1.5 pl-3 pr-7 text-sm font-semibold">{LANGS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
                  <button type="button" onClick={() => ear.stop(false)} className="font-semibold underline underline-offset-2">Cancel</button>
                </div>
              )}
              {ear.error && <p role="alert" className="mb-2 rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm text-red-800">{ear.error}</p>}
              <div className="flex items-end gap-1.5 rounded-[24px] border border-[#cfc8b8] bg-white p-1.5 pl-2 focus-within:border-charcoal">
                {modules.includes("extraction") && <><input ref={file} type="file" hidden accept=".pdf,.csv,.txt,.md,image/jpeg,image/png,image/webp" onChange={(e) => upload(e.target.files?.[0])} /><button type="button" disabled={!!busy} className={ICON} aria-label="Read a property document" title="Read a property document (PDF, photo, CSV)" onClick={() => file.current?.click()}><Paperclip className="h-[18px] w-[18px]" /></button></>}
                <textarea ref={box} rows={1} value={text} maxLength={6000} disabled={!free} readOnly={ear.on} aria-label="Your question" placeholder={ear.on ? "Speak now…" : free ? "Ask a question…" : "Please choose one of the questions above"} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(hover: hover)").matches) { e.preventDefault(); if (ear.on) ear.stop(); else if (!busy) ask(text); } }}
                  className="max-h-[140px] min-h-[40px] flex-1 resize-none border-0 bg-transparent px-2 py-2 text-base leading-6 outline-none focus:ring-0" />
                {free && !(busy && stop.current) && <button type="button" disabled={!!busy} onClick={() => (ear.on ? ear.stop() : listen())} aria-pressed={ear.on} aria-label={ear.on ? "Finish and send" : "Speak"} title={ear.on ? "Finish and send" : "Speak"} className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition disabled:opacity-40 ${ear.on ? "bg-[#b3261e] text-white" : "text-charcoal/70 hover:bg-[#efece5] hover:text-charcoal"}`}><Mic className="h-[19px] w-[19px]" /></button>}
                {busy && stop.current ? <button type="button" onClick={() => stop.current?.abort()} aria-label="Stop" title="Stop" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-charcoal text-white"><Square className="h-3.5 w-3.5 fill-current" /></button>
                  : <button aria-label="Send" title="Send" disabled={!text.trim() || !!busy} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gold text-charcoal transition hover:bg-[#c7a25c] disabled:opacity-40">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-5 w-5" />}</button>}
              </div>
              <p className="mt-1.5 text-center text-xs text-charcoal/50">AI can make mistakes. Only an offer confirms price and dates.</p>
            </form>
          )}
        </>
      )}
    </section>
  );
}
