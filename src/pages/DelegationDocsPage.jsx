import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, Loader2, Plus, Trash2, Save, Check, Send, RotateCcw, ChevronDown } from "lucide-react";
import { supabase } from "../lib/supabase.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useProperties } from "../hooks/useProperties.js";
import { DOC_CSS, LetterPages, ProposalPages, InvoicePages } from "../components/docs/DocPages.jsx";
import { compute, docFromDelegation, withDefaults, money, longDate } from "../utils/delegationDocs.js";

/* ---------------- small form pieces (admin editor) ---------------- */
const inp = "h-9 w-full rounded-lg border border-charcoal/15 bg-white px-2.5 text-[13px] text-charcoal outline-none focus:border-gold";
function F({ label, children, className = "" }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-charcoal/50">{label}</span>
      {children}
    </label>
  );
}
const T = ({ value, onChange, ...p }) => <input className={inp} value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...p} />;
const TA = ({ value, onChange, rows = 2, ...p }) => (
  <textarea className={`${inp} h-auto py-1.5`} rows={rows} value={value ?? ""} onChange={(e) => onChange(e.target.value)} {...p} />
);
function Section({ title, on, onToggle, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-charcoal/10 bg-white">
      <div className="flex items-center gap-2 px-3 py-2.5">
        {onToggle && (
          <input type="checkbox" checked={!!on} onChange={(e) => { onToggle(e.target.checked); if (e.target.checked) setOpen(true); }}
            className="h-4 w-4 accent-[#b8924a]" title="Include this service" />
        )}
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex flex-1 items-center justify-between text-left text-sm font-bold text-charcoal">
          {title}
          <ChevronDown className={`h-4 w-4 text-charcoal/40 transition ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open && <div className="space-y-2.5 border-t border-charcoal/[0.06] p-3">{children}</div>}
    </div>
  );
}
/** Editable list of rows: cols = [[key, label, width]] */
function Rows({ rows, cols, onChange, blank, addLabel = "Add row" }) {
  const set = (i, k, v) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div className="space-y-1.5">
      {rows.map((r, i) => (
        <div key={i} className="flex items-end gap-1.5">
          {cols.map(([k, label, w]) => (
            <label key={k} className="min-w-0" style={{ flex: w || 1 }}>
              {i === 0 && <span className="mb-0.5 block truncate text-[9px] font-bold uppercase text-charcoal/45">{label}</span>}
              <input className={inp} value={r[k] ?? ""} onChange={(e) => set(i, k, e.target.value)} />
            </label>
          ))}
          <button type="button" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Remove row"
            className="grid h-9 w-8 shrink-0 place-items-center rounded-lg text-charcoal/40 hover:bg-red-50 hover:text-red-600">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...rows, { ...blank }])}
        className="inline-flex items-center gap-1 text-xs font-bold text-gold hover:text-charcoal">
        <Plus className="h-3.5 w-3.5" /> {addLabel}
      </button>
    </div>
  );
}

/** Name + designation for every bedroom (both optional). Empty = "Delegate 1, 2, …". */
function DelegateNames({ rows, onChange }) {
  const [open, setOpen] = useState(false);
  const total = rows.reduce((s, r) => s + (Number(r.beds) || 0), 0);
  const filled = rows.reduce((s, r) => s + (r.delegates || []).filter((d) => d?.name || d?.title).length, 0);
  const set = (ri, bi, k, v) =>
    onChange(rows.map((r, i) => {
      if (i !== ri) return r;
      const list = Array.from({ length: Number(r.beds) || 0 }, (_, j) => ({ name: "", title: "", ...(r.delegates?.[j] || {}) }));
      list[bi] = { ...list[bi], [k]: v };
      return { ...r, delegates: list };
    }));
  let n = 0;
  return (
    <div className="rounded-lg border border-charcoal/10 bg-cloud/50">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between px-2.5 py-2 text-left text-xs font-bold text-charcoal">
        <span>Delegates per bedroom <span className="font-medium text-charcoal/50">· optional · {filled}/{total} named</span></span>
        <ChevronDown className={`h-4 w-4 text-charcoal/40 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="space-y-2.5 border-t border-charcoal/10 p-2.5">
          {total === 0 && <p className="text-xs text-charcoal/50">Set the number of beds for each property first.</p>}
          {rows.map((r, ri) => (Number(r.beds) || 0) > 0 && (
            <div key={ri}>
              <p className="mb-1 truncate text-[11px] font-bold text-charcoal/70">{r.name || `Property ${ri + 1}`}</p>
              <div className="space-y-1">
                {Array.from({ length: Number(r.beds) || 0 }, (_, bi) => {
                  n += 1;
                  const d = r.delegates?.[bi] || {};
                  return (
                    <div key={bi} className="flex items-center gap-1.5">
                      <span className="w-[74px] shrink-0 text-[10px] font-semibold leading-tight text-charcoal/50">Bedroom {bi + 1}<br />Delegate {n}</span>
                      <input className={inp} placeholder="Name (optional)" value={d.name || ""} onChange={(e) => set(ri, bi, "name", e.target.value)} />
                      <input className={inp} placeholder="Designation (optional)" value={d.title || ""} onChange={(e) => set(ri, bi, "title", e.target.value)} />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const DOCS = [
  ["letter", "1 Covering Letter"],
  ["proposal", "2 Proposal"],
  ["invoice", "3 Invoice and Contract"],
];

export default function DelegationDocsPage() {
  const { id } = useParams();
  const { role, user, loading: authLoading } = useAuth();
  const isAdmin = role === "admin";
  const { properties } = useProperties();
  const byId = useMemo(() => Object.fromEntries(properties.map((p) => [p.id, p])), [properties]);

  const [deleg, setDeleg] = useState(null);
  const [doc, setDoc] = useState(null);
  const [status, setStatus] = useState("draft");
  const [exists, setExists] = useState(false);
  const [state, setState] = useState("loading"); // loading | ready | missing | setup | notissued
  const [tab, setTab] = useState("proposal");
  const [saving, setSaving] = useState("");
  const [busy, setBusy] = useState("");
  const [qr, setQr] = useState({ ref: "", pay: "" });
  const pagesRef = useRef(null);

  /* ---------- load ---------- */
  useEffect(() => {
    if (authLoading || !user) return;
    let off = false;
    (async () => {
      const { data: d, error: dErr } = await supabase
        .from("delegations")
        .select("*, agents(name), delegation_items(id,status,property_id,properties(title))")
        .eq("id", id).maybeSingle();
      if (off) return;
      if (dErr || !d) { setState("missing"); return; }
      setDeleg(d);
      const { data: row, error } = await supabase.from("delegation_docs").select("data,status").eq("delegation_id", id).maybeSingle();
      if (off) return;
      if (error) { setState(/delegation_docs|schema cache|relation/i.test(error.message || "") ? "setup" : "missing"); return; }
      if (row) { setDoc(withDefaults(row.data)); setStatus(row.status); setExists(true); setState("ready"); }
      else if (isAdmin) { setDoc(null); setState("ready"); } // filled from the delegation below
      else setState("notissued");
    })();
    return () => { off = true; };
  }, [id, authLoading, user, isAdmin]);

  // admin, no saved set yet → start from the delegation (waits for the property list for prices)
  useEffect(() => {
    if (state === "ready" && !doc && deleg && isAdmin && properties.length) setDoc(docFromDelegation(deleg, byId));
  }, [state, doc, deleg, isAdmin, properties.length, byId]);

  const c = useMemo(() => (doc ? compute(doc) : null), [doc]);

  /* ---------- QR codes ---------- */
  useEffect(() => {
    if (!doc || !c) return;
    let off = false;
    import("qrcode").then(async (m) => {
      const QR = m.default || m;
      const opt = { margin: 1, width: 240, errorCorrectionLevel: "M" };
      const ref = await QR.toDataURL(`${doc.ref} · ${doc.brand} · CHF ${money(c.total)}`, opt);
      const pay = await QR.toDataURL(
        `INV-${doc.ref}\nCHF ${money(c.pay1)} due ${longDate(doc.invoice.deadline1)}\nIBAN ${doc.invoice.iban || "-"}\n${doc.invoice.holder || ""}`, opt);
      if (!off) setQr({ ref, pay });
    }).catch(() => {});
    return () => { off = true; };
  }, [doc?.ref, doc?.brand, doc?.invoice?.iban, doc?.invoice?.holder, doc?.invoice?.deadline1, c?.total, c?.pay1]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- editor helpers ---------- */
  const set = (k, v) => setDoc((d) => ({ ...d, [k]: v }));
  const setIn = (g, k, v) => setDoc((d) => ({ ...d, [g]: { ...d[g], [k]: v } }));

  const save = async (nextStatus = status) => {
    setSaving("saving");
    const { error } = await supabase.from("delegation_docs").upsert({
      delegation_id: id, data: doc, status: nextStatus, updated_by: user.id, updated_at: new Date().toISOString(),
    });
    if (error) { setSaving(""); alert(error.message || "Could not save."); return; }
    setStatus(nextStatus); setExists(true); setSaving("saved");
    setTimeout(() => setSaving(""), 1800);
  };
  const refill = () => {
    if (!window.confirm("Reload the properties and dates from the delegation? Prices you typed for the properties are replaced.")) return;
    const fresh = docFromDelegation(deleg, byId);
    setDoc((d) => ({ ...d, stayFrom: fresh.stayFrom, stayTo: fresh.stayTo, accommodation: { ...d.accommodation, rows: fresh.accommodation.rows } }));
  };

  /* ---------- PDF (every page → one A4 page) ---------- */
  const download = async (which) => {
    if (busy) return;
    if (which !== tab) { setTab(which); await new Promise((r) => setTimeout(r, 250)); }
    setBusy(which);
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
      if (document.fonts?.ready) await document.fonts.ready;
      const pages = [...pagesRef.current.querySelectorAll("[data-doc-page]")];
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
      for (let i = 0; i < pages.length; i++) {
        const canvas = await html2canvas(pages[i], { scale: 2.2, useCORS: true, backgroundColor: "#ffffff", logging: false });
        if (i) pdf.addPage("a4", "portrait");
        pdf.addImage(canvas.toDataURL("image/jpeg", 0.93), "JPEG", 0, 0, 210, 297);
      }
      const names = { letter: "1 Covering Letter", proposal: "2 Proposal", invoice: "Invoice and Contract" };
      pdf.save(`${names[which]} ${doc.ref}.pdf`);
    } catch (e) {
      console.error(e);
      alert("Could not create the PDF. Please try again.");
    } finally { setBusy(""); }
  };
  const downloadProperties = async () => {
    if (busy) return;
    const list = [...new Set((deleg.delegation_items || []).filter((i) => i.status !== "removed").map((i) => i.property_id))]
      .map((pid) => byId[pid]).filter(Boolean);
    if (!list.length) { alert("No properties in this delegation."); return; }
    setBusy("props");
    try {
      const { downloadCatalogue } = await import("../utils/catalogPdf.js");
      await downloadCatalogue(list, { title: `${doc.to || deleg.name} · Properties`, filename: `3 Properties ${doc.ref}.pdf`, isAdmin: false, priceCode: false });
    } catch { alert("Could not create the PDF. Please try again."); } finally { setBusy(""); }
  };

  /* ---------- states ---------- */
  const back = isAdmin ? "/admin/delegations" : `/agent/delegations/${id}`;
  const Msg = ({ children }) => (
    <div className="mx-auto max-w-xl px-5 py-24 text-center">
      <p className="text-charcoal/70">{children}</p>
      <Link to={back} className="btn-outline mt-6 inline-flex"><ArrowLeft className="h-4 w-4" /> Back</Link>
    </div>
  );
  if (authLoading || state === "loading") return <div className="p-16 text-center text-charcoal/50">Loading documents…</div>;
  if (!user) return <Msg>Please sign in.</Msg>;
  if (state === "missing") return <Msg>This delegation was not found.</Msg>;
  if (state === "setup") return <Msg>Documents are not set up yet — run supabase/schema_docs_fix23.sql in the Supabase SQL Editor.</Msg>;
  if (state === "notissued") return <Msg>The documents for this delegation have not been issued yet. The admin prepares the prices first.</Msg>;
  if (!doc || !c) return <div className="p-16 text-center text-charcoal/50">Preparing…</div>;

  const acc = doc.accommodation;

  return (
    <div className="min-h-screen bg-[#e9e6e6]">
      <style>{DOC_CSS}</style>

      {/* toolbar */}
      <div className="sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b-2 border-[#B64455] bg-white px-4 py-2.5">
        <Link to={back} className="mr-1 inline-flex items-center gap-1 text-sm font-semibold text-charcoal/60 hover:text-charcoal">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <b className="mr-2 truncate text-base text-charcoal">{deleg.name}</b>
        {DOCS.map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={`rounded-md border px-3 py-1.5 text-[13px] font-semibold transition ${tab === k ? "border-[#B64455] bg-[#B64455] text-white" : "border-[#B64455] bg-white text-[#B64455] hover:bg-[#FBF0F1]"}`}>
            {label}
          </button>
        ))}
        <span className="flex-1" />
        <button type="button" onClick={() => download(tab)} disabled={!!busy}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#B64455] px-3.5 py-1.5 text-[13px] font-bold text-white hover:bg-[#8f2f3d] disabled:opacity-60">
          {busy === tab ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download PDF
        </button>
        <button type="button" onClick={downloadProperties} disabled={!!busy}
          className="inline-flex items-center gap-1.5 rounded-md border border-charcoal/20 bg-white px-3 py-1.5 text-[13px] font-semibold text-charcoal hover:border-charcoal disabled:opacity-60">
          {busy === "props" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Properties PDF
        </button>
      </div>

      <div className={`mx-auto flex max-w-[1500px] flex-col gap-4 p-4 ${isAdmin ? "xl:flex-row xl:items-start" : ""}`}>
        {/* ============ ADMIN EDITOR ============ */}
        {isAdmin && (
          <aside className="w-full shrink-0 space-y-2.5 xl:sticky xl:top-[62px] xl:max-h-[calc(100vh-78px)] xl:w-[430px] xl:overflow-y-auto xl:pr-1">
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3">
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${status === "issued" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                {status === "issued" ? "Issued — the agent can open it" : exists ? "Draft — only admins see it" : "New — not saved yet"}
              </span>
              <span className="flex-1" />
              <button type="button" onClick={() => save()} disabled={saving === "saving"}
                className="inline-flex items-center gap-1.5 rounded-full bg-charcoal px-3.5 py-1.5 text-xs font-bold text-white hover:bg-gold disabled:opacity-60">
                {saving === "saving" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : saving === "saved" ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                {saving === "saved" ? "Saved" : "Save"}
              </button>
              {status === "issued" ? (
                <button type="button" onClick={() => save("draft")} className="rounded-full border border-charcoal/20 px-3 py-1.5 text-xs font-bold text-charcoal hover:border-charcoal">Back to draft</button>
              ) : (
                <button type="button" onClick={() => save("issued")} className="inline-flex items-center gap-1.5 rounded-full bg-[#1d5c4a] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#164a3b]">
                  <Send className="h-3.5 w-3.5" /> Save &amp; issue to agent
                </button>
              )}
            </div>

            <div className="rounded-xl bg-white p-3 text-[13px] text-charcoal/70">
              Total <b className="text-charcoal">CHF {money(c.total)}</b> · advance <b className="text-charcoal">CHF {money(c.advance)}</b> · agent: {deleg.agents?.name || "—"}
            </div>

            <Section title="General" defaultOpen>
              <F label="To (client)"><T value={doc.to} onChange={(v) => set("to", v)} placeholder="The Government of …, or whomsoever it may concern" /></F>
              <div className="grid grid-cols-2 gap-2">
                <F label="Reference"><T value={doc.ref} onChange={(v) => set("ref", v)} /></F>
                <F label="Header title"><T value={doc.brand} onChange={(v) => set("brand", v)} /></F>
                <F label="Date of issue"><T type="date" value={doc.issueDate} onChange={(v) => set("issueDate", v)} /></F>
                <F label="Valid (days)"><T type="number" value={doc.validDays} onChange={(v) => set("validDays", v)} /></F>
                <F label="Stay from"><T type="date" value={doc.stayFrom} onChange={(v) => set("stayFrom", v)} /></F>
                <F label="Stay to"><T type="date" value={doc.stayTo} onChange={(v) => set("stayTo", v)} /></F>
                <F label="Delegates"><T type="number" value={doc.delegates} onChange={(v) => set("delegates", v)} /></F>
                <F label="Rooms note"><T value={doc.roomsNote} onChange={(v) => set("roomsNote", v)} /></F>
              </div>
              <F label="Event line"><T value={doc.event} onChange={(v) => set("event", v)} /></F>
            </Section>

            <Section title={`Accommodation · CHF ${money(c.accTotal)}`} defaultOpen>
              <Rows rows={acc.rows} onChange={(v) => setIn("accommodation", "rows", v)}
                blank={{ name: "", det: "", beds: 1, baths: 1, chf: "" }} addLabel="Add property"
                cols={[["name", "Property", 2.2], ["det", "Details", 2.6], ["beds", "Beds", 0.7], ["baths", "Baths", 0.7], ["chf", "CHF", 1.3]]} />
              {/* who sleeps in which bedroom (optional) → shown in Schedule A of the proposal */}
              <DelegateNames rows={acc.rows} onChange={(v) => setIn("accommodation", "rows", v)} />
              <div className="grid grid-cols-3 gap-2">
                <F label="Called"><T value={acc.kind} onChange={(v) => setIn("accommodation", "kind", v)} placeholder="private chalets" /></F>
                <F label="Mgmt fee %"><T type="number" value={acc.feePct} onChange={(v) => setIn("accommodation", "feePct", v)} /></F>
                <F label="VAT %"><T type="number" value={acc.vatPct} onChange={(v) => setIn("accommodation", "vatPct", v)} /></F>
              </div>
              <F label="Letter text (empty = automatic)"><TA value={acc.letter} onChange={(v) => setIn("accommodation", "letter", v)} /></F>
              <button type="button" onClick={refill} className="inline-flex items-center gap-1 text-xs font-bold text-charcoal/60 hover:text-charcoal">
                <RotateCcw className="h-3.5 w-3.5" /> Reload properties from the delegation
              </button>
            </Section>

            <Section title={`Event location${doc.venue.on ? ` · CHF ${money(c.venue)}` : ""}`} on={doc.venue.on} onToggle={(v) => setIn("venue", "on", v)}>
              <div className="grid grid-cols-2 gap-2">
                <F label="Venue name"><T value={doc.venue.name} onChange={(v) => setIn("venue", "name", v)} placeholder="P106" /></F>
                <F label="Amount incl. VAT (CHF)"><T value={doc.venue.amount} onChange={(v) => setIn("venue", "amount", v)} /></F>
              </div>
              <F label="Headline"><T value={doc.venue.headline} onChange={(v) => setIn("venue", "headline", v)} placeholder="Six days · up to 35 seated guests · professional kitchen access" /></F>
              <F label="What is included / excluded"><TA rows={3} value={doc.venue.note} onChange={(v) => setIn("venue", "note", v)} /></F>
              <F label="Letter text (empty = automatic)"><TA value={doc.venue.letter} onChange={(v) => setIn("venue", "letter", v)} /></F>
            </Section>

            <Section title={`Catering${doc.catering.on ? ` · CHF ${money(c.catEx)} excl.` : ""}`} on={doc.catering.on} onToggle={(v) => setIn("catering", "on", v)}>
              <div className="grid grid-cols-4 gap-2">
                <F label="Title" className="col-span-2"><T value={doc.catering.title} onChange={(v) => setIn("catering", "title", v)} placeholder="Indian catering at P106" /></F>
                <F label="Guests"><T value={doc.catering.guests} onChange={(v) => setIn("catering", "guests", v)} /></F>
                <F label="Days"><T value={doc.catering.days} onChange={(v) => setIn("catering", "days", v)} /></F>
              </div>
              <F label="Headline"><T value={doc.catering.headline} onChange={(v) => setIn("catering", "headline", v)} placeholder="Six days · breakfast, lunch and dinner for 14 guests" /></F>
              <Rows rows={doc.catering.items} onChange={(v) => setIn("catering", "items", v)} blank={{ item: "", basis: "", chf: "" }} addLabel="Add item"
                cols={[["item", "Item", 2], ["basis", "Basis", 2.6], ["chf", "CHF excl. VAT", 1.3]]} />
              <div className="grid grid-cols-3 gap-2">
                <F label="VAT %"><T type="number" value={doc.catering.vatPct} onChange={(v) => setIn("catering", "vatPct", v)} /></F>
                <F label="Note under the table" className="col-span-2"><T value={doc.catering.note} onChange={(v) => setIn("catering", "note", v)} /></F>
              </div>
              <F label="Letter text (empty = automatic)"><TA value={doc.catering.letter} onChange={(v) => setIn("catering", "letter", v)} /></F>
            </Section>

            <Section title={`Chauffeur service${doc.chauffeur.on ? ` · CHF ${money(c.chIncl)}` : ""}`} on={doc.chauffeur.on} onToggle={(v) => setIn("chauffeur", "on", v)}>
              <div className="grid grid-cols-4 gap-2">
                <F label="Days"><T type="number" value={doc.chauffeur.days} onChange={(v) => setIn("chauffeur", "days", v)} /></F>
                <F label="Hours/day"><T type="number" value={doc.chauffeur.hours} onChange={(v) => setIn("chauffeur", "hours", v)} /></F>
                <F label="Driver room"><T type="number" value={doc.chauffeur.driverRate} onChange={(v) => setIn("chauffeur", "driverRate", v)} /></F>
                <F label="Driver meals"><T type="number" value={doc.chauffeur.mealRate} onChange={(v) => setIn("chauffeur", "mealRate", v)} /></F>
              </div>
              <Rows rows={doc.chauffeur.vehicles} onChange={(v) => setIn("chauffeur", "vehicles", v)} blank={{ name: "", perDay: "" }} addLabel="Add vehicle"
                cols={[["name", "Vehicle", 2.5], ["perDay", "Per day excl. VAT", 1.3]]} />
              <div className="grid grid-cols-3 gap-2">
                <F label="VAT %"><T type="number" value={doc.chauffeur.vatPct} onChange={(v) => setIn("chauffeur", "vatPct", v)} /></F>
                <F label="Short summary" className="col-span-2"><T value={doc.chauffeur.summary} onChange={(v) => setIn("chauffeur", "summary", v)} placeholder="2 V-Class, 1 S-Class, 1 E-Class" /></F>
              </div>
              <F label="Letter text (empty = automatic)"><TA value={doc.chauffeur.letter} onChange={(v) => setIn("chauffeur", "letter", v)} /></F>
            </Section>

            <Section title="Flights (indicative, not in the total)" on={doc.flights.on} onToggle={(v) => setIn("flights", "on", v)}>
              <div className="grid grid-cols-4 gap-2">
                <F label="Route" className="col-span-2"><T value={doc.flights.route} onChange={(v) => setIn("flights", "route", v)} placeholder="Delhi to Zürich round trip" /></F>
                <F label="Passengers"><T value={doc.flights.pax} onChange={(v) => setIn("flights", "pax", v)} /></F>
                <F label="Currency"><T value={doc.flights.currency} onChange={(v) => setIn("flights", "currency", v)} /></F>
              </div>
              <Rows rows={doc.flights.rows} onChange={(v) => setIn("flights", "rows", v)} blank={{ airline: "", cls: "", pp: "", total: "" }} addLabel="Add fare"
                cols={[["airline", "Airline", 1.4], ["cls", "Class", 1.6], ["pp", "Per person", 1.2], ["total", "Total", 1.2]]} />
              <F label="Notes (schedules etc.)"><TA rows={3} value={doc.flights.notes} onChange={(v) => setIn("flights", "notes", v)} /></F>
              <F label="Letter text (empty = automatic)"><TA value={doc.flights.letter} onChange={(v) => setIn("flights", "letter", v)} /></F>
            </Section>

            <Section title="Payment and invoice">
              <div className="grid grid-cols-2 gap-2">
                <F label="Advance % (accommodation)"><T type="number" value={doc.advancePct} onChange={(v) => set("advancePct", v)} /></F>
                <F label="Invoice date"><T type="date" value={doc.invoice.date} onChange={(v) => setIn("invoice", "date", v)} /></F>
                <F label="Payment 1 %"><T type="number" value={doc.invoice.pay1Pct} onChange={(v) => setIn("invoice", "pay1Pct", v)} /></F>
                <F label="Deadline time"><T value={doc.invoice.time} onChange={(v) => setIn("invoice", "time", v)} /></F>
                <F label="Deadline 1"><T type="date" value={doc.invoice.deadline1} onChange={(v) => setIn("invoice", "deadline1", v)} /></F>
                <F label="Deadline 2"><T type="date" value={doc.invoice.deadline2} onChange={(v) => setIn("invoice", "deadline2", v)} /></F>
              </div>
              <F label="Issued by (company)"><T value={doc.invoice.issuer} onChange={(v) => setIn("invoice", "issuer", v)} /></F>
              <F label="Company address / VAT (one per line)"><TA rows={3} value={doc.invoice.issuerLines} onChange={(v) => setIn("invoice", "issuerLines", v)} /></F>
              <F label="IBAN"><T value={doc.invoice.iban} onChange={(v) => setIn("invoice", "iban", v)} placeholder="CH.. .... .... .... .... ." /></F>
              <F label="Account holder and address"><T value={doc.invoice.holder} onChange={(v) => setIn("invoice", "holder", v)} /></F>
            </Section>
          </aside>
        )}

        {/* ============ PREVIEW (these exact pages become the PDF) ============ */}
        <div className="min-w-0 flex-1 overflow-x-auto">
          <div ref={pagesRef} className="updoc" style={{ width: "210mm", margin: "0 auto" }}>
            {tab === "letter" && <LetterPages doc={doc} c={c} qr={qr.ref} />}
            {tab === "proposal" && <ProposalPages doc={doc} c={c} qr={qr.ref} />}
            {tab === "invoice" && <InvoicePages doc={doc} c={c} qr={qr.ref} payQr={qr.pay} />}
          </div>
        </div>
      </div>
    </div>
  );
}
