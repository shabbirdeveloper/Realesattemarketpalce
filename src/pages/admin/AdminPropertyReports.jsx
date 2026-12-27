import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search, Loader2, Info } from "lucide-react";
import {
  listPropertyReports, updatePropertyReport, deletePropertyReport, getCoverPhotos,
} from "../../services/propertyReports.js";
import { parseReport, ReasonIcon, plural } from "../../utils/reports.jsx";
import { cdn } from "../../config/cloudinary.js";
import { displayLogin } from "../../utils/username.js";

const fmt = (d) =>
  d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

/** One report, like the v30 design: photo · name · reason chip · details · date · Fixed / Nothing wrong. */
export function ReportRow({ r, cover, onChange, onDelete }) {
  const [busy, setBusy] = useState("");
  const set = async (status) => {
    setBusy(status);
    try { onChange(await updatePropertyReport(r.id, { status })); }
    catch (e) { alert(e.message || "Could not save."); }
    finally { setBusy(""); }
  };
  const p = r.property;
  const rep = parseReport(r.message);
  const open = r.status === "open" || r.status === "in_progress";
  const img = rep.photos[0] || cover;
  const who = r.reporter_name || displayLogin(r.reporter_email) || "";
  return (
    <li className={`grid grid-cols-[56px_minmax(0,1fr)] items-start gap-x-3.5 gap-y-3 rounded-[24px] border border-[#e0dbd0] bg-[#fcfbf7] p-3 sm:grid-cols-[72px_minmax(0,1fr)_auto] ${open ? "" : "opacity-60"}`}>
      {img ? (
        <img src={cdn(img, 300)} alt="" className="h-[46px] w-14 rounded-[10px] object-cover sm:h-[58px] sm:w-[72px]" />
      ) : (
        <span className="h-[46px] w-14 rounded-[10px] bg-mist sm:h-[58px] sm:w-[72px]" />
      )}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {p?.slug ? (
            <Link to={`/property/${p.slug}`} className="font-bold text-charcoal underline underline-offset-2">{p.title}</Link>
          ) : (
            <b className="font-bold">{p?.title || "Deleted property"}</b>
          )}
          {p?.vendor_code && <span className="rounded bg-charcoal px-1.5 py-0.5 text-[10px] font-bold text-white">{p.vendor_code}</span>}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fbe3dc] px-2.5 py-[3px] text-[12.5px] font-bold text-[#9a3412]">
            <ReasonIcon k={rep.k} size={14} width={2} />{rep.reason}
          </span>
        </div>
        {rep.summary && <p className="mt-1 text-sm text-charcoal">{rep.summary}</p>}
        {rep.note && <p className="mt-1 whitespace-pre-wrap text-sm italic text-[#4b4740]">“{rep.note}”</p>}
        {rep.photos.length > 1 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {rep.photos.map((u) => <img key={u} src={cdn(u, 200)} alt="" className="h-10 w-14 rounded-md object-cover ring-2 ring-[#c2410c]" />)}
          </div>
        )}
        <small className="mt-1 block text-[12.5px] text-[#8a8478]">
          {fmt(r.created_at)}{who ? ` · by ${who}${r.reporter_role ? ` (${r.reporter_role})` : ""}` : ""}
          {r.status === "resolved" ? " · Fixed" : r.status === "dismissed" ? " · Checked, nothing wrong" : ""}
          {p?.slug && <> · <Link to={`/property/${p.slug}?edit=1`} className="font-semibold text-[#765920] underline underline-offset-2">Edit listing</Link></>}
          {" · "}
          <button type="button" onClick={() => onDelete(r)} className="font-semibold text-[#8a8478] underline underline-offset-2 hover:text-red-600">Delete</button>
        </small>
      </div>
      {open ? (
        <div className="col-span-2 flex gap-1.5 sm:col-span-1 sm:flex-col">
          <button type="button" disabled={!!busy} onClick={() => set("resolved")}
            className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-gold px-6 py-3.5 text-[15px] font-bold text-charcoal transition hover:bg-[#c7a25c] disabled:opacity-60">
            {busy === "resolved" && <Loader2 className="h-4 w-4 animate-spin" />}Fixed
          </button>
          <button type="button" disabled={!!busy} onClick={() => set("dismissed")}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-[#b5ad9d] bg-[#fcfbf7] px-4 py-2.5 text-sm font-semibold text-charcoal transition hover:border-charcoal disabled:opacity-60">
            {busy === "dismissed" && <Loader2 className="h-4 w-4 animate-spin" />}Nothing wrong
          </button>
        </div>
      ) : (
        <button type="button" disabled={!!busy} onClick={() => set("open")}
          className="col-span-2 self-start justify-self-start text-xs font-semibold text-[#765920] underline underline-offset-2 sm:col-span-1 sm:justify-self-end">
          Reopen
        </button>
      )}
    </li>
  );
}

export default function AdminPropertyReports() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("active"); // active | all | resolved
  const [q, setQ] = useState("");
  const [covers, setCovers] = useState({});

  useEffect(() => {
    listPropertyReports()
      .then((list) => {
        setRows(list);
        getCoverPhotos(list.map((r) => r.property_id)).then(setCovers).catch(() => {});
      })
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

  const openCount = counts.active;
  return (
    <div className="mx-auto max-w-[1240px]">
      <div className="mb-6">
        <h1 className="flex items-center gap-2.5 font-heading text-[34px] font-bold leading-tight tracking-[-.025em] text-charcoal sm:text-[40px]">
          Reports
          <span title="Agents report wrong details on a property. Correct the listing, then mark the report fixed."
            className="grid h-6 w-6 cursor-help place-items-center rounded-full text-[#765920]">
            <Info className="h-[18px] w-[18px]" />
          </span>
        </h1>
        <p className="mt-1 text-[15px] text-[#625d54]">{openCount ? plural(openCount, "open report") : "No open reports."}</p>
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {[["active", "Open"], ["resolved", "Closed"], ["all", "All"]].map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={`h-[34px] rounded-full border px-[13px] text-[13.5px] font-semibold transition ${tab === k ? "border-charcoal bg-charcoal text-white" : "border-[#b5ad9d] bg-white text-charcoal hover:border-charcoal"}`}>
            {label} <span className="ml-0.5 opacity-60">{counts[k]}</span>
          </button>
        ))}
        <label className="ml-auto flex h-10 w-full items-center gap-2 rounded-full border border-[#e0dbd0] bg-[#fcfbf7] px-4 sm:w-72">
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
        <div className="rounded-[24px] border border-dashed border-[#e0dbd0] bg-[#fcfbf7] px-6 py-14 text-center text-sm text-charcoal/55">
          {rows.length === 0 ? "No reports yet." : "Nothing here."}
        </div>
      ) : (
        <ul className="grid gap-2.5">
          {shown.map((r) => <ReportRow key={r.id} r={r} cover={covers[r.property_id]} onChange={onChange} onDelete={onDelete} />)}
        </ul>
      )}
    </div>
  );
}
