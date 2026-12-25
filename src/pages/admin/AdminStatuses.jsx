import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Info, ChevronLeft, ChevronRight, Check, Download, Loader2, X, Pencil } from "lucide-react";
import { useProperties, updatePropertyFlag } from "../../hooks/useProperties.js";
import StageBadge from "../../components/StageBadge.jsx";
import { imgUrl } from "../../utils/media.js";
import { SALE_STATUS, ORDER, NEXT_WEF, NOTICES, canMove, setSaleStatus, setRareFind, setNotice } from "../../services/propertyFlags.js";
import { listPropertyReports, deletePropertyReport } from "../../services/propertyReports.js";
import Sheet from "../../components/v35/Sheet.jsx";
import { ReportRow } from "./AdminPropertyReports.jsx";
import { plural } from "../../utils/reports.jsx";

/* Vendor admin page from "Rebook preview 30": move each property one step at a time
   (Available → Offered → Reserved → Sold out, or Book for next year), Rare find switch,
   open reports on top. */

const TILE_BAR = { "": "#b5ad9d", available: "#1f7a4f", offered: "#b8924a", reserved: "#57524a", sold: "#1a1a1a", next: "#1d5c4a" };
const PAGE = 24;
const rawUrl = (g) => (typeof g === "string" ? g : g?.url || "");

function Tip({ text }) {
  return (
    <span title={text} className="inline-grid h-5 w-5 cursor-help place-items-center rounded-full text-[#765920]" aria-label={text}>
      <Info className="h-4 w-4" />
    </span>
  );
}

function Steps({ status }) {
  const i = ORDER.indexOf(status);
  return (
    <ol className={`relative m-0 grid list-none grid-cols-4 p-0 ${i < 0 ? "opacity-45" : ""}`} aria-label={`Status ${i + 1} of 4`}>
      {ORDER.map((k, j) => {
        const done = j < i, now = j === i;
        return (
          <li key={k} aria-current={now ? "step" : undefined}
            className="relative grid justify-items-center gap-1.5 text-center text-[11.5px] font-semibold text-[#6b665c] sm:text-[12.5px]">
            {j > 0 && <span className={`absolute right-1/2 top-[14px] h-0.5 w-full ${j <= i ? "bg-[#1d5c4a]" : "bg-[#e0dbd0]"}`} />}
            <i className={`relative z-[1] grid h-[30px] w-[30px] place-items-center rounded-full border-2 text-[13px] font-bold not-italic ${
              done ? "border-[#1d5c4a] bg-[#1d5c4a] text-white"
                : now ? "border-charcoal bg-charcoal text-white shadow-[0_0_0_4px_#1a1a1a1f]"
                  : "border-[#b5ad9d] bg-[#fcfbf7] text-[#6b665c]"}`}>
              {done ? <Check className="h-[15px] w-[15px]" strokeWidth={3} /> : j + 1}
            </i>
            <span className={now ? "text-charcoal" : ""}>{SALE_STATUS[k].label}</span>
          </li>
        );
      })}
    </ol>
  );
}

const pill = "inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-[#b5ad9d] bg-[#fcfbf7] px-4 text-sm font-semibold text-charcoal transition hover:border-charcoal disabled:cursor-not-allowed disabled:opacity-45";
const goldBtn = "inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full bg-gold px-5 text-[15px] font-bold text-charcoal transition hover:bg-[#c7a25c] disabled:opacity-60";
const darkBtn = "inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-full bg-charcoal px-5 text-[15px] font-bold text-white transition hover:bg-black disabled:opacity-60";

function StatusCard({ p, busy, onMove, onRare, onNotice }) {
  const s = p.saleStatus || "available";
  const i = ORDER.indexOf(s);
  const back = i > 0 ? ORDER[i - 1] : null;
  const fwd = i >= 0 ? ORDER[i + 1] : null;
  const rare = !!p.rareOn;
  return (
    <article className="grid gap-4 rounded-[20px] border border-[#e0dbd0] bg-[#fcfbf7] p-4 sm:gap-[18px] sm:p-5">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3.5 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
        {p.gallery?.[0] ? (
          <img src={imgUrl(p.gallery[0], 300)} alt="" loading="lazy" className="h-[52px] w-16 rounded-xl bg-mist object-cover sm:h-[60px] sm:w-[76px]" />
        ) : <span className="h-[52px] w-16 rounded-xl bg-mist sm:h-[60px] sm:w-[76px]" />}
        <div className="min-w-0">
          <h3 className="break-words text-[17px] font-bold leading-tight sm:text-lg">
            {p.title}
            {p.vendorCode && <span className="ml-2 rounded bg-charcoal px-1.5 py-0.5 align-middle text-[10px] font-bold text-white">{p.vendorCode}</span>}
          </h3>
          <p className="mt-0.5 truncate text-[14.5px] text-[#4b4740]">{p.address || p.location}{p.propertyType ? ` · ${p.propertyType}` : ""}</p>
        </div>
        <StageBadge stage={s} className="col-start-2 -mt-1.5 justify-self-start self-start sm:col-start-auto sm:mt-0" />
      </div>

      <Steps status={s} />

      {i < 0 ? (
        <>
          <p className="text-[14.5px] text-[#4b4740]">Open for booking for the {NEXT_WEF} WEF, outside the 1 to 4 sequence.</p>
          <div className="grid"><button type="button" disabled={busy} className={goldBtn} onClick={() => onMove(p, "available")}>Return to Available</button></div>
        </>
      ) : (
        <div className="grid grid-cols-2 items-center gap-2.5 sm:flex sm:flex-wrap">
          {back && (
            <button type="button" disabled={busy} className={`${pill} min-h-[46px] ${fwd ? "" : ""}`} onClick={() => onMove(p, back)}>
              <ChevronLeft className="h-[17px] w-[17px]" />Back to {SALE_STATUS[back].label}
            </button>
          )}
          {fwd ? (
            <button type="button" disabled={busy} className={`${fwd === "sold" ? darkBtn : goldBtn} ${back ? "" : "col-span-2"} sm:ml-auto`}
              onClick={() => onMove(p, fwd)}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}Move to {SALE_STATUS[fwd].label}<ChevronRight className="h-[17px] w-[17px]" />
            </button>
          ) : (
            <span className="text-center text-sm font-semibold text-[#4b4740] sm:ml-auto">Final step reached</span>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-[18px] gap-y-2.5 border-t border-[#e0dbd0] pt-4">
        {s !== "next" && (
          <button type="button" className={pill} disabled={busy || !canMove(s, "next")}
            title={canMove(s, "next") ? "" : "Only from Available or Sold out"} onClick={() => onMove(p, "next")}>
            {SALE_STATUS.next.label}
          </button>
        )}
        <span className="inline-flex items-center gap-2.5 text-[14.5px] font-semibold">
          <span>Rare find</span>
          <button type="button" role="switch" aria-checked={rare} aria-label={`Rare find for ${p.title}`} disabled={busy}
            onClick={() => onRare(p, !rare)}
            className={`h-[30px] w-[50px] rounded-full p-[3px] transition ${rare ? "bg-gold" : "bg-[#d8d1c2]"}`}>
            <i className={`block h-6 w-6 rounded-full bg-white shadow-[0_1px_3px_#0003] transition-transform ${rare ? "translate-x-5" : ""}`} />
          </button>
          <Tip text="Shows “Rare find! This place is usually booked” to agents. Use it only when it is true." />
        </span>
        <Link to={`/property/${p.slug}`} className="ml-auto font-semibold text-charcoal underline underline-offset-2">View</Link>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-[#e0dbd0] pt-4 text-[14.5px]">
        <span className="min-w-0 break-words text-[#4b4740]">{p.notice ? <>Notice: <b className="text-charcoal">{p.notice}</b></> : "No notice"}</span>
        <button type="button" className={`${pill} flex-none`} disabled={busy} onClick={() => onNotice(p)}><Pencil className="h-4 w-4" />Notice</button>
      </div>
    </article>
  );
}

/** One short line under the status, for agents (v35). */
function NoticeSheet({ p, onClose, onSave }) {
  const known = !p.notice || NOTICES.includes(p.notice);
  const [pick, setPick] = useState(known ? p.notice || "" : null);
  const [own, setOwn] = useState(known ? "" : p.notice);
  return (
    <Sheet title="Notice on this property" onClose={onClose}>
      <p className="vcount">{p.title}. Agents see the notice on the property.</p>
      <div className="vnotes">
        {["", ...NOTICES].map((n) => (
          <label key={n || "none"}><input type="radio" name="vn" checked={pick === n && !own} onChange={() => { setPick(n); setOwn(""); }} /><span>{n || "No notice"}</span></label>
        ))}
      </div>
      <label htmlFor="vnOwn" className="text-[14px] font-semibold">Or your own words</label>
      <input id="vnOwn" maxLength={90} value={own} onChange={(e) => { setOwn(e.target.value); if (e.target.value) setPick(null); else setPick(""); }} />
      <button type="button" className="vbtn gold wide" onClick={() => onSave(own.trim() || pick || "")}>Save notice</button>
    </Sheet>
  );
}

function exportCsv(list) {
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t]/.test(s)) s = "'" + s; // no spreadsheet formulas
    return `"${s.replace(/"/g, '""')}"`;
  };
  const rows = [
    ["Property", "Code", "Status", "Rare find", "Address", "Type", "Bedrooms", "Bathrooms", "Max guests"],
    ...list.map((p) => [p.title, p.vendorCode, SALE_STATUS[p.saleStatus || "available"].label, p.rareOn ? "Yes" : "", p.address, p.propertyType, p.bedrooms, p.bathrooms, p.maxGuests]),
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  a.download = "properties-status.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export default function AdminStatuses() {
  const { properties, loading } = useProperties();
  const [only, setOnly] = useState("");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [busy, setBusy] = useState(null); // property id
  const [sold, setSold] = useState(null); // property waiting for "payment received"
  const [paid, setPaid] = useState(false);
  const [note, setNote] = useState(null); // property whose notice is being edited
  const [toast, setToast] = useState("");
  const [reports, setReports] = useState([]);

  useEffect(() => {
    listPropertyReports()
      .then((list) => setReports(list.filter((r) => r.status === "open" || r.status === "in_progress")))
      .catch(() => {});
  }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { setShown(PAGE); }, [only, q]);

  const all = useMemo(() => properties.filter((p) => !p.archivedAt), [properties]);
  const count = (k) => all.filter((p) => (p.saleStatus || "available") === k).length;
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return all.filter((p) => (!only || (p.saleStatus || "available") === only) &&
      (!t || `${p.title} ${p.vendorCode || ""} ${p.address || ""} ${p.location || ""}`.toLowerCase().includes(t)));
  }, [all, only, q]);
  const byId = useMemo(() => Object.fromEntries(all.map((p) => [p.id, p])), [all]);

  const doMove = async (p, to) => {
    setBusy(p.id);
    try {
      const f = await setSaleStatus(p.id, to);
      updatePropertyFlag(p.id, { status: f.status, rare: f.rare });
      setToast(`${p.title}: ${SALE_STATUS[f.status].label}`);
    } catch (e) {
      setToast(e.message || "Could not change the status.");
    } finally {
      setBusy(null);
    }
  };
  const onMove = (p, to) => {
    if (to === "sold") { setPaid(false); setSold(p); return; }
    doMove(p, to);
  };
  const onRare = async (p, on) => {
    setBusy(p.id);
    try {
      const f = await setRareFind(p.id, on);
      updatePropertyFlag(p.id, { status: f.status, rare: f.rare });
      setToast(on ? `${p.title}: Rare find on` : `${p.title}: Rare find off`);
    } catch (e) {
      setToast(e.message || "Could not save.");
    } finally {
      setBusy(null);
    }
  };

  const saveNotice = async (p, text) => {
    setBusy(p.id);
    setNote(null);
    try {
      const f = await setNotice(p.id, text);
      updatePropertyFlag(p.id, f);
      setToast(f.notice ? `${p.title}: notice saved` : `${p.title}: notice removed`);
    } catch (e) {
      setToast(e.message || "Could not save.");
    } finally {
      setBusy(null);
    }
  };

  const tile = (k, n, t) => (
    <button key={k || "all"} type="button" aria-pressed={only === k} onClick={() => setOnly(k)}
      className={`relative grid min-w-[104px] flex-none gap-0.5 overflow-hidden rounded-[18px] border px-3.5 py-3 text-left transition sm:px-4 sm:py-3.5 ${
        only === k ? "border-charcoal bg-charcoal text-white" : "border-[#e0dbd0] bg-[#fcfbf7] text-charcoal hover:border-[#b8ad97]"}`}>
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: TILE_BAR[k] }} />
      <b className="font-heading text-[22px] leading-[1.1] sm:text-[26px]">{n}</b>
      <span className={`text-sm font-semibold ${only === k ? "text-[#e7e1d4]" : "text-[#4b4740]"}`}>{t}</span>
    </button>
  );

  return (
    <div className="mx-auto max-w-[1240px]">
      <p className="text-xs font-bold uppercase tracking-[.14em] text-[#765920]">Vendor admin</p>
      <div className="mb-6 mt-1 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-[34px] font-bold leading-tight tracking-[-.025em] sm:text-[40px]">Properties</h1>
          <p className="mt-1 text-[15px] text-[#625d54]">Move each property one step at a time. Sold out needs payment received.</p>
        </div>
        <button type="button" className={pill} onClick={() => exportCsv(list)}><Download className="h-4 w-4" />Export</button>
      </div>

      <div className="-mx-5 mb-7 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-6 sm:gap-2.5 sm:px-0 [&::-webkit-scrollbar]:hidden" role="group" aria-label="Show by status">
        {tile("", all.length, "All")}
        {[...ORDER, "next"].map((k) => tile(k, count(k), SALE_STATUS[k].label))}
      </div>

      {/* open reports, fixed in one tap */}
      {reports.length > 0 && (
        <div className="mb-8">
          <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-heading text-2xl font-bold">
                Reports <Tip text="Agents report wrong details on a property. Correct the listing, then mark the report fixed." />
              </h2>
              <span className="text-[15px] text-[#625d54]">{plural(reports.length, "open report")}</span>
            </div>
            <Link to="/admin/property-reports" className="text-sm font-semibold text-[#765920] underline underline-offset-2">All reports</Link>
          </div>
          <ul className="grid gap-2.5">
            {reports.slice(0, 5).map((r) => (
              <ReportRow key={r.id} r={r} cover={rawUrl(byId[r.property_id]?.gallery?.[0])}
                onChange={(u) => setReports((prev) => (u.status === "open" || u.status === "in_progress" ? prev.map((x) => (x.id === u.id ? u : x)) : prev.filter((x) => x.id !== u.id)))}
                onDelete={async (x) => {
                  if (!window.confirm("Delete this report? This cannot be undone.")) return;
                  try { await deletePropertyReport(x.id); setReports((prev) => prev.filter((y) => y.id !== x.id)); } catch (e) { alert(e.message || "Delete failed."); }
                }} />
            ))}
          </ul>
        </div>
      )}

      <label className="mb-5 flex h-11 w-full items-center gap-2 rounded-full border border-[#e0dbd0] bg-[#fcfbf7] px-4 sm:w-80">
        <Search className="h-4 w-4 text-gold" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, code or street…"
          className="w-full border-0 bg-transparent text-sm outline-none focus:ring-0" />
      </label>

      {loading && !all.length ? (
        <p className="text-charcoal/50">Loading…</p>
      ) : list.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-[#e0dbd0] bg-[#fcfbf7] px-6 py-14 text-center text-sm text-charcoal/55">
          No property has this status.
        </div>
      ) : (
        <>
          <div className="grid gap-[18px] [grid-template-columns:repeat(auto-fill,minmax(min(100%,420px),1fr))]">
            {list.slice(0, shown).map((p) => (
              <StatusCard key={p.id} p={p} busy={busy === p.id} onMove={onMove} onRare={onRare} onNotice={setNote} />
            ))}
          </div>
          {list.length > shown && (
            <div className="mt-6 text-center">
              <button type="button" className={pill} onClick={() => setShown((n) => n + PAGE)}>
                Show more ({list.length - shown} left)
              </button>
            </div>
          )}
        </>
      )}

      {/* "Set to Sold out?" — only once payment is received */}
      {sold && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[#0b171c99] sm:items-center sm:p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setSold(null); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="soldTitle"
            className="w-full rounded-t-[28px] bg-[#fcfbf7] px-5 pb-6 pt-6 sm:w-[min(520px,calc(100vw-32px))] sm:rounded-[20px] sm:p-7">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="soldTitle" className="font-heading text-[24px] font-bold tracking-[-.025em]">Set to Sold out?</h2>
              <button type="button" onClick={() => setSold(null)} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full bg-[#e7e2d7]"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-[15px] text-[#625d54]">{sold.title} can only be Sold out once payment is received. Reserved alone is not Sold out.</p>
            <label className="mt-4 flex cursor-pointer items-center gap-3 font-semibold">
              <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} className="h-5 w-5 accent-[#765920]" />
              Payment has been received
            </label>
            <div className="mt-6 flex items-center justify-between gap-4">
              <button type="button" className="font-semibold underline underline-offset-2" onClick={() => setSold(null)}>Cancel</button>
              <button type="button" disabled={!paid} className={`${darkBtn} max-w-[210px] flex-1`}
                onClick={() => { const p = sold; setSold(null); doMove(p, "sold"); }}>
                Set to Sold out
              </button>
            </div>
          </div>
        </div>
      )}

      {note && <NoticeSheet p={note} onClose={() => setNote(null)} onSave={(t) => saveNotice(note, t)} />}

      {toast && (
        <div role="status" className="fixed bottom-6 left-1/2 z-[90] -translate-x-1/2 rounded-full bg-charcoal px-5 py-3 text-sm font-semibold text-white shadow-lift">
          {toast}
        </div>
      )}
    </div>
  );
}
