import { useEffect, useRef, useState } from "react";
import { Check, Download, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { useProperties } from "../../hooks/useProperties.js";
import { getPropertyBySlug } from "../../services/properties.js";
import { ensuiteOf, floorKind, floorShort } from "../../utils/rooms.js";
import { VAT, DEPOSIT, congressKm, hasLift, priceParts, rentOf, townOf, walkMin } from "../../utils/homes.js";

const slug = (t) => String(t || "file").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "file";
/** A cell that starts like a formula is made harmless for Excel. */
const cell = (v) => { let s = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(s) && typeof v !== "number") s = `'${s}`; return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function saveCsv(rows, name) { // with BOM and semicolons, so Excel opens it with the right letters and columns
  const url = URL.createObjectURL(new Blob([`\ufeff${rows.map((r) => r.map(cell).join(";")).join("\r\n")}`], { type: "text/csv;charset=utf-8" })), a = Object.assign(document.createElement("a"), { href: url, download: `rebook-${slug(name)}.csv` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
/** Tables of an answer (Markdown) as rows, or null. */
export function tableOf(text) {
  const rows = String(text || "").split("\n").filter((l) => /^\s*\|.+\|\s*$/.test(l) && !/^[\s|:-]+$/.test(l)).map((l) => l.trim().slice(1, -1).split("|").map((c) => c.trim().replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*`]/g, "")));
  return rows.length > 1 ? rows : null;
}

/** A file the assistant prepared. start = download at once (a new answer); from the history only by button. */
export default function FileCard({ f, start, role }) {
  const { properties, loading } = useProperties(), [state, setState] = useState(""), [err, setErr] = useState(""), began = useRef(false), alive = useRef(true);
  const list = f.ids.map((id) => properties.find((p) => p.id === id)).filter(Boolean), admin = role === "admin", pdf = f.kind === "pdf";
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const go = async (format) => {
    if (state && state !== "done") return; setErr(""); setState("0%"); const show = (d, n) => alive.current && setState(`${Math.min(99, Math.round((d / Math.max(1, n)) * 100))}%`);
    try {
      if (!list.length) throw new Error("none");
      if (!pdf) {
        saveCsv([["Property", "Link", ...(admin ? ["Owner code", "Address"] : []), "Place", "Kind", "Bedrooms", "Bathrooms", "En-suite", "Lift", "Floor", "Number of Floors", "Max. guests", "Rent WEF week CHF", `VAT ${VAT}% CHF`, `Deposit ${DEPOSIT}% CHF`, "Total CHF", "Walk to Congress, min (estimate)", "Status"],
          ...list.map((p) => { const q = priceParts(p), km = congressKm(p); return [p.title, `${window.location.origin}/property/${p.slug}`, ...(admin ? [p.vendorCode, p.address] : []), townOf(p), p.propertyType, p.bedrooms, p.bathrooms, ensuiteOf(p), { true: "Yes", false: "No" }[hasLift(p)], floorKind(p.propertyType) === "floor" ? floorShort(p.floorNumber) : "", floorKind(p.propertyType) === "floors" ? p.numberOfFloors : "", p.maxGuests, rentOf(p), q?.vat, q?.dep, q?.total, km == null ? "" : walkMin(km), String(p.stage || "").replace("_", " ")]; })], f.title);
      } else {
        const m = await import("../../utils/brochurePdf.js");
        if (list.length === 1) await m.downloadBrochure((await getPropertyBySlug(list[0].slug).catch(() => null)) || list[0], { isAdmin: admin, format, onProgress: show });
        else await m.downloadCatalogue(list, { title: f.title, filename: `rebook-${slug(f.title)}.pdf`, isAdmin: admin, format, onProgress: show });
      }
      if (alive.current) setState("done");
    } catch (e) { console.error(e); if (alive.current) { setState(""); setErr("The file could not be created. Please try again."); } }
  };
  useEffect(() => { if (start && !began.current && !loading && list.length) { began.current = true; go(f.format); } }, [start, loading, list.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const busy = state && state !== "done", Icon = pdf ? FileText : FileSpreadsheet, B = ({ format, children }) => <button type="button" disabled={busy || !list.length} onClick={() => go(format)} className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#b5ad9d] bg-white px-4 text-sm font-semibold transition hover:border-charcoal disabled:opacity-50"><Download className="h-4 w-4" />{children}</button>;
  return (
    <section className="rounded-2xl border border-[#e0dbd0] bg-white p-4" aria-label={f.title}>
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#f3ead7] text-[#765920]"><Icon className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1"><b className="block truncate">{f.title}</b><span className="text-[13px] text-charcoal/60">{pdf ? "PDF" : "Excel list (CSV)"}, {f.ids.length === 1 ? "1 property" : `${f.ids.length} properties`}</span></div>
        <span role="status" className="flex items-center gap-1.5 text-sm font-semibold">{busy ? <><Loader2 className="h-4 w-4 animate-spin" />{state}</> : state === "done" ? <><Check className="h-4 w-4 text-emerald-700" />Downloaded</> : null}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">{pdf ? <><B format="landscape">A4</B><B format="portrait">For the phone</B></> : <B>Download</B>}</div>
      {err && <p role="alert" className="mt-2 text-sm text-red-700">{err}</p>}
      {!loading && list.length > 0 && list.length < f.ids.length && <p className="mt-2 text-sm text-charcoal/60">{f.ids.length - list.length} are no longer visible for you.</p>}
    </section>
  );
}
