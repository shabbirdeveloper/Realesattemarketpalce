import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FileDown, X, Loader2, Check } from "lucide-react";
import { ACTIVE_LOCATIONS, matchesLocation } from "../../config/locations.js";
import { priceOf } from "../../utils/filterProperties.js";

/** 75'000 → "75 Name"; 14'000 → "14 Name"; no price / on request → name unchanged. */
function withPriceCode(p) {
  const n = priceOf(p);
  if (!(n >= 1000)) return p;
  const k = Math.round(n / 1000);
  return { ...p, title: `${k} ${p.title || ""}`.trim() };
}

const PART_SIZE ={ short: 60, full: 15 }; // properties per PDF file (keeps the browser from running out of memory)

/**
 * Admin → Listings → "Download PDF": the whole site (or one vendor / location)
 * as catalogue PDFs in the brochure design. Big sets are split into parts.
 */
export default function SitePdfExport({ properties }) {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState("all"); // all | v:EW | l:Davos Platz
  const [detail, setDetail] = useState("short"); // short | full
  const [format, setFormat] = useState("landscape");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [done, setDone] = useState("");
  const stop = useRef(false);

  const vendors = useMemo(() => {
    const m = {};
    properties.forEach((p) => {
      const v = String(p.vendorCode || "").split("-")[0].trim().toUpperCase();
      if (v) m[v] = (m[v] || 0) + 1;
    });
    return Object.entries(m).sort((a, b) => a[0].localeCompare(b[0]));
  }, [properties]);

  const live = useMemo(() => properties.filter((p) => !p.archivedAt), [properties]);
  const vendorOf = (p) => String(p.vendorCode || "").split("-")[0].trim().toUpperCase();

  // Jobs = list of { label, items } — one job per PDF set
  const jobs = useMemo(() => {
    if (scope === "each") {
      return vendors.map(([v]) => ({ label: `${v} properties`, items: live.filter((p) => vendorOf(p) === v) }));
    }
    if (scope.startsWith("v:")) {
      const v = scope.slice(2);
      return [{ label: `${v} properties`, items: live.filter((p) => vendorOf(p) === v) }];
    }
    if (scope.startsWith("l:")) return [{ label: scope.slice(2), items: live.filter((p) => matchesLocation(p, scope.slice(2))) }];
    return [{ label: "All properties", items: live }];
  }, [live, scope, vendors]);

  const size = PART_SIZE[detail];
  const total = jobs.reduce((s, j) => s + j.items.length, 0);
  const files = jobs.reduce((s, j) => s + Math.max(1, Math.ceil(j.items.length / size)), 0);

  const start = async () => {
    if (!total || busy) return;
    setBusy(true);
    setDone("");
    stop.current = false;
    let made = 0;
    try {
      const { downloadCatalogue } = await import("../../utils/catalogPdf.js");
      for (const job of jobs) {
        if (!job.items.length) continue;
        const parts = Math.max(1, Math.ceil(job.items.length / size));
        const slug = job.label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        for (let k = 0; k < parts; k++) {
          if (stop.current) break;
          // Admin copy: short price code before the name (CHF 75'000 → "75 Name").
          // Only in this PDF — the website keeps showing the original title/price.
          const chunk = job.items.slice(k * size, (k + 1) * size).map(withPriceCode);
          const partTxt = `${job.label}${parts > 1 ? ` · part ${k + 1}/${parts}` : ""} · file ${made + 1}/${files}`;
          await downloadCatalogue(chunk, {
            title: `${job.label}${parts > 1 ? ` (${k + 1}/${parts})` : ""}`,
            filename: `rebook-${slug}${parts > 1 ? `-part-${k + 1}` : ""}.pdf`,
            isAdmin: true,
            format,
            maxPhotos: detail === "short" ? 2 : 0,
            shouldStop: () => stop.current,
            onProgress: (d, n) => setStatus(`${partTxt} · photos ${d}/${n}`),
          });
          made++;
        }
        if (stop.current) break;
      }
      setDone(stop.current ? `Stopped — ${made} file${made === 1 ? "" : "s"} downloaded.` : `Done — ${made} file${made === 1 ? "" : "s"} downloaded.`);
    } catch (e) {
      setDone(e.message === "cancelled" ? `Stopped — ${made} file${made === 1 ? "" : "s"} downloaded.` : "Could not create the PDF. Please try again.");
    } finally {
      setBusy(false);
      setStatus("");
    }
  };

  const Choice = ({ value, cur, set, children }) => (
    <button type="button" onClick={() => set(value)} disabled={busy}
      className={`flex-1 rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
        cur === value ? "border-charcoal bg-charcoal text-white" : "border-charcoal/15 bg-white text-charcoal hover:border-gold"}`}>
      {children}
    </button>
  );

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn bg-red-500 text-white hover:bg-red-600">
        <FileDown className="h-4 w-4" /> Download PDF
      </button>

      {open && createPortal(
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-charcoal/50 p-4"
          onClick={(e) => { if (e.target === e.currentTarget && !busy) setOpen(false); }}>
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-cloud shadow-lift">
            <div className="flex items-center justify-between border-b border-charcoal/[0.06] bg-white px-5 py-4">
              <h3 className="flex items-center gap-2 text-lg font-bold text-charcoal"><FileDown className="h-5 w-5 text-red-500" /> Site PDF</h3>
              <button type="button" onClick={() => { if (!busy) setOpen(false); }} aria-label="Close"><X className="h-5 w-5 text-charcoal/50" /></button>
            </div>

            <div className="space-y-4 p-5">
              <label className="block text-xs font-bold uppercase tracking-wide text-charcoal/55">
                Which properties
                <select value={scope} onChange={(e) => setScope(e.target.value)} disabled={busy}
                  className="mt-1.5 h-11 w-full rounded-xl border border-charcoal/15 bg-white px-3 text-sm font-medium normal-case tracking-normal text-charcoal">
                  <option value="all">All properties — one PDF ({live.length})</option>
                  <option value="each">Every vendor — separate PDF per vendor ({vendors.length} vendors)</option>
                  <optgroup label="One vendor">
                    {vendors.map(([v, n]) => <option key={v} value={`v:${v}`}>{v} ({n})</option>)}
                  </optgroup>
                  <optgroup label="One location">
                    {ACTIVE_LOCATIONS.map((l) => <option key={l} value={`l:${l}`}>{l}</option>)}
                  </optgroup>
                </select>
              </label>

              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-charcoal/55">Detail</p>
                <div className="mt-1.5 flex gap-2">
                  <Choice value="short" cur={detail} set={setDetail}>Short · 3 pages each</Choice>
                  <Choice value="full" cur={detail} set={setDetail}>Full · all photos</Choice>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-charcoal/55">Layout</p>
                <div className="mt-1.5 flex gap-2">
                  <Choice value="landscape" cur={format} set={setFormat}>Landscape (A4)</Choice>
                  <Choice value="portrait" cur={format} set={setFormat}>Portrait (mobile)</Choice>
                </div>
              </div>

              <p className="rounded-xl bg-white px-4 py-3 text-sm text-charcoal/70">
                <b className="text-charcoal">{total}</b> properties → <b className="text-charcoal">{files} PDF file{files === 1 ? "" : "s"}</b>
                {scope === "each" ? " (one per vendor, big vendors split)" : files > 1 ? ` (max ${size} properties each)` : ""}.
                {files > 1 && <span className="mt-1 block text-xs text-charcoal/50">If the browser asks “Allow multiple downloads”, press Allow.</span>}
              </p>

              {(busy || done) && (
                <p className={`flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium ${busy ? "bg-gold/10 text-charcoal" : "bg-emerald-50 text-emerald-700"}`}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  {busy ? status || "Preparing…" : done}
                </p>
              )}

              <div className="flex gap-2">
                {busy ? (
                  <button type="button" onClick={() => { stop.current = true; }} className="btn-outline flex-1 justify-center py-2.5 text-sm">Stop</button>
                ) : (
                  <button type="button" onClick={() => setOpen(false)} className="btn-outline flex-1 justify-center py-2.5 text-sm">Close</button>
                )}
                <button type="button" onClick={start} disabled={busy || !total}
                  className="btn flex-1 justify-center bg-red-500 py-2.5 text-sm text-white hover:bg-red-600 disabled:opacity-50">
                  <FileDown className="h-4 w-4" /> Download
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
