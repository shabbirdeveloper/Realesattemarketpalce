import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Flag, Pencil, ExternalLink, Trash2, Search, Loader2, Save } from "lucide-react";
import {
  REPORT_STATUS, listPropertyReports, updatePropertyReport, deletePropertyReport,
} from "../../services/propertyReports.js";
import { displayLogin } from "../../utils/username.js";

const fmt = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

/** One report: message, who sent it, status select, admin note. */
function ReportRow({ r, onChange, onDelete }) {
  const [note, setNote] = useState(r.admin_note || "");
  const [busy, setBusy] = useState(false);
  useEffect(() => setNote(r.admin_note || ""), [r.admin_note]);

  const save = async (patch) => {
    setBusy(true);
    try { onChange(await updatePropertyReport(r.id, patch)); }
    catch (e) { alert(e.message || "Could not save."); }
    finally { setBusy(false); }
  };

  const p = r.property;
  const st = REPORT_STATUS[r.status] || REPORT_STATUS.open;
  return (
    <div className="rounded-2xl border border-charcoal/[0.06] bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-semibold text-charcoal">
            {p?.title || "Deleted property"}
            {p?.vendor_code && <span className="rounded bg-charcoal px-1.5 py-0.5 text-[10px] font-bold text-white">{p.vendor_code}</span>}
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}>{st.label}</span>
          </p>
          <p className="mt-0.5 text-xs text-charcoal/50">
            {fmt(r.created_at)} · by <b className="font-semibold text-charcoal/70">{r.reporter_name || displayLogin(r.reporter_email) || "User"}</b>
            {r.reporter_role ? ` (${r.reporter_role})` : ""}
            {r.reporter_email ? ` · ${displayLogin(r.reporter_email)}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {p?.slug && (
            <>
              <Link to={`/property/${p.slug}`} target="_blank" title="View on site"
                className="grid h-9 w-9 place-items-center rounded-lg border border-charcoal/10 text-charcoal transition hover:border-gold hover:text-gold">
                <ExternalLink className="h-4 w-4" />
              </Link>
              <Link to={`/admin/edit/${p.slug}`} title="Edit property"
                className="grid h-9 w-9 place-items-center rounded-lg border border-charcoal/10 text-charcoal transition hover:border-gold hover:text-gold">
                <Pencil className="h-4 w-4" />
              </Link>
            </>
          )}
          <button type="button" title="Delete report" onClick={() => onDelete(r)}
            className="grid h-9 w-9 place-items-center rounded-lg border border-charcoal/10 text-charcoal transition hover:border-red-500 hover:text-red-600">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <p className="mt-3 whitespace-pre-wrap rounded-xl bg-cloud px-4 py-3 text-sm text-charcoal">{r.message}</p>

      <div className="mt-3 grid gap-2 sm:grid-cols-[180px_minmax(0,1fr)_auto]">
        <select
          value={r.status}
          disabled={busy}
          onChange={(e) => save({ status: e.target.value })}
          className="h-10 rounded-xl border border-charcoal/15 bg-white px-3 text-sm font-medium"
        >
          {Object.entries(REPORT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Admin note (only admins see this)"
          maxLength={1000}
          className="h-10 rounded-xl border border-charcoal/15 bg-white px-3 text-sm"
        />
        <button type="button" disabled={busy || note === (r.admin_note || "")} onClick={() => save({ admin_note: note.trim() || null })}
          className="btn h-10 justify-center bg-charcoal px-4 text-sm text-white hover:bg-gold disabled:opacity-40">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save note
        </button>
      </div>
      {r.resolved_at && <p className="mt-2 text-[11px] text-charcoal/45">Closed {fmt(r.resolved_at)}</p>}
    </div>
  );
}

export default function AdminPropertyReports() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("active"); // active | all | resolved
  const [q, setQ] = useState("");

  useEffect(() => {
    listPropertyReports()
      .then(setRows)
      .catch((e) => setError(/property_reports|schema cache/i.test(e.message || "")
        ? "Run supabase/schema_reports_fix20.sql in the Supabase SQL Editor first."
        : e.message || "Could not load reports."))
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(() => ({
    active: rows.filter((r) => r.status === "open" || r.status === "in_progress").length,
    resolved: rows.filter((r) => r.status === "resolved" || r.status === "dismissed").length,
    all: rows.length,
  }), [rows]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (tab === "active" && !(r.status === "open" || r.status === "in_progress")) return false;
      if (tab === "resolved" && !(r.status === "resolved" || r.status === "dismissed")) return false;
      if (!t) return true;
      return `${r.message} ${r.property?.title || ""} ${r.property?.vendor_code || ""} ${r.reporter_name || ""} ${r.reporter_email || ""}`
        .toLowerCase().includes(t);
    });
  }, [rows, tab, q]);

  const onChange = (u) => setRows((prev) => prev.map((x) => (x.id === u.id ? u : x)));
  const onDelete = async (r) => {
    if (!window.confirm("Delete this report? This cannot be undone.")) return;
    try {
      await deletePropertyReport(r.id);
      setRows((prev) => prev.filter((x) => x.id !== r.id));
    } catch (e) { alert(e.message || "Delete failed."); }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-charcoal">
          <Flag className="h-5 w-5 text-red-500" /> Property Reports
        </h1>
        <p className="text-sm text-charcoal/55">Reports sent from the website by agents, vendors and admins.</p>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {[["active", "Open"], ["resolved", "Closed"], ["all", "All"]].map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${tab === k ? "bg-charcoal text-white" : "bg-white text-charcoal/70 hover:text-gold"}`}>
            {label} <span className="ml-1 opacity-60">{counts[k]}</span>
          </button>
        ))}
        <label className="ml-auto flex h-10 w-full items-center gap-2 rounded-full border border-charcoal/10 bg-white px-4 sm:w-72">
          <Search className="h-4 w-4 text-gold" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reports…"
            className="w-full border-0 bg-transparent text-sm outline-none focus:ring-0" />
        </label>
      </div>

      {loading ? (
        <p className="text-charcoal/50">Loading…</p>
      ) : error ? (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-charcoal/15 bg-white px-6 py-14 text-center text-sm text-charcoal/55">
          {rows.length === 0 ? "No reports yet." : "Nothing here."}
        </div>
      ) : (
        <div className="space-y-3">
          {shown.map((r) => <ReportRow key={r.id} r={r} onChange={onChange} onDelete={onDelete} />)}
        </div>
      )}
    </div>
  );
}
