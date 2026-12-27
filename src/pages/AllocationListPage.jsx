import { useEffect, useState } from "react";
import { Printer } from "lucide-react";

const WORDS = { 0: "Studios & Others", 1: "One Bedroom", 2: "Two Bedrooms", 3: "Three Bedrooms",
  4: "Four Bedrooms", 5: "Five Bedrooms", 6: "Six Bedrooms", 7: "Seven Bedrooms" };

/**
 * Allocation List — light, elegant Rebook A4 PDF.
 * Data arrives via sessionStorage from the Admin Property Directory.
 */
const letterId = (i) => {
  let s = ""; i = Number(i);
  do { s = String.fromCharCode(65 + (i % 26)) + s; i = Math.floor(i / 26) - 1; } while (i >= 0);
  return s;
};

export default function AllocationListPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    try { setData(JSON.parse(sessionStorage.getItem("sp_allocation") || "null")); }
    catch { setData(null); }
  }, []);

  if (!data || !data.rows?.length)
    return (
      <div className="flex min-h-screen items-center justify-center bg-cloud p-6 text-center text-charcoal/55">
        No selection found — select properties in Admin → Property Table and
        click "Allocation PDF".
      </div>
    );

  const groups = {};
  const rowsWithIds = data.rows.map((r, i) => ({ ...r, _id: letterId(i) }));
  rowsWithIds.forEach((r) => {
    const b = Number(r.bedrooms) || 0;
    (groups[b] = groups[b] || []).push(r);
  });
  const beds = Object.keys(groups).map(Number).sort((a, b) => a - b);

  return (
    <div className="min-h-screen bg-cloud py-8 print:bg-white print:py-0">
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 0; }
          html, body { background: #fff !important; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .al-page { width: 210mm; margin: 0 auto; box-shadow: none !important; border-radius: 0 !important; }
          .al-row { break-inside: avoid; page-break-inside: avoid; }
          .al-section { break-inside: avoid-page; }
          .al-sechead { break-after: avoid; }
        }
        .al-table {
          border-collapse: separate; border-spacing: 0; width: 100%; font-size: 13px;
          border: 1px solid rgba(26,26,26,.14); border-radius: 10px; overflow: hidden;
        }
        .al-table th {
          padding: 10px 12px; text-align: left; color: #6e5526;
          background: #f6efe2;                     /* soft gold band */
          font-weight: 800; font-size: 10.5px; letter-spacing: .09em; text-transform: uppercase;
          border-bottom: 2px solid #B8924A;
        }
        .al-table th + th { border-left: 1px solid rgba(184,146,74,.25); }
        .al-table td {
          padding: 11px 12px; vertical-align: top; color: #1a1a1a;
          font-weight: 500; line-height: 1.45;
          border-bottom: 1px solid rgba(26,26,26,.1);
          background: #fff;
        }
        .al-table td + td { border-left: 1px solid rgba(26,26,26,.06); }
        .al-table tbody tr:nth-child(even) td { background: #faf8f4; }  /* zebra */
        .al-table tbody tr:last-child td { border-bottom: none; }
        .al-link { color: #1a56db; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
        .al-link:hover { color: #0f3ea8; }
      `}</style>

      <div className="al-page mx-auto max-w-4xl rounded-2xl bg-white shadow-soft">
        {/* Toolbar (screen only) */}
        <div className="flex justify-end p-4 print:hidden">
          <button onClick={() => window.print()} className="btn-gold">
            <Printer className="h-4 w-4" /> Print / Save as PDF
          </button>
        </div>

        {/* Compact header — thin black + gold rule */}
        <div className="px-12 pt-6">
          <div className="h-[3px] w-full bg-charcoal" />
          <div className="mt-[3px] h-px w-full bg-gold" />
          <div className="flex flex-wrap items-end justify-between gap-2 py-4">
            <div>
              <h1 className="font-serif text-2xl font-bold uppercase tracking-wide text-charcoal">
                {data.title || "Allocation List"}
              </h1>
            </div>
            <div className="text-right text-xs font-medium leading-relaxed text-charcoal/70">
              {data.dates && <p>Rental dates · <b className="text-charcoal">{data.dates}</b></p>}
              <p>
                Properties · <b className="text-charcoal">{data.rows.length}</b>
                <span className="mx-2 text-gold">·</span>
                Issued · <b className="text-charcoal">{new Date().toLocaleDateString("en-GB")}</b>
              </p>
            </div>
          </div>
          <div className="h-px w-full bg-gold" />
          <div className="mt-[3px] h-[2px] w-full bg-charcoal/80" />
        </div>

        <div className="px-12 pb-8 pt-6">
          {beds.map((b) => (
            <div key={b} className="al-section mb-8">
              <div className="al-sechead mb-1 flex items-baseline gap-4">
                <h2 className="font-serif text-lg font-bold uppercase tracking-[0.1em] text-charcoal">
                  {WORDS[b] || `${b} Bedrooms`}
                </h2>
                <span className="h-px flex-1 bg-charcoal/15" />
                <span className="text-[11px] font-bold uppercase tracking-wide text-charcoal/55">
                  {groups[b].length} propert{groups[b].length === 1 ? "y" : "ies"}
                </span>
              </div>

              <table className="al-table">
                <thead>
                  <tr>
                    <th style={{ width: "5%" }}>ID</th>
                    <th style={{ width: "20%" }}>Address · Click for Pictures</th>
                    <th style={{ width: "7%" }}>Beds</th>
                    <th style={{ width: "15%" }}>Distance to Congress</th>
                    <th style={{ width: "26%" }}>Description</th>
                    <th style={{ width: "13%" }}>Rental Dates</th>
                    <th style={{ width: "14%", textAlign: "right" }}>Price CHF</th>
                  </tr>
                </thead>
                <tbody>
                  {groups[b].map((r, i) => (
                    <tr key={i} className="al-row">
                      <td style={{ fontWeight: 800, color: "#8a6d35" }}>{r.code || r._id}</td>
                      <td>
                        {r.link
                          ? <a href={r.link} className="al-link">{r.title}</a>
                          : <b className="text-charcoal">{r.title}</b>}
                      </td>
                      <td style={{ textAlign: "center" }}>{r.bedrooms || "—"}</td>
                      <td>{r.congress || "—"}</td>
                      <td>{r.description || "—"}{(r.bathrooms || r.floor) && <span style={{ display: "block", marginTop: 2, fontWeight: 600 }}>{[r.bathrooms, r.floor].filter(Boolean).join(" · ")}</span>}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{data.dates || "—"}</td>
                      <td style={{ whiteSpace: "nowrap", textAlign: "right", fontWeight: 700, color: "#1a1a1a" }}>
                        {r.price && r.price !== "Price on request" ? r.price : "on request"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

          <div className="mt-2 flex items-center justify-between pt-1 text-[11px] font-semibold text-charcoal/60">
            <span>excl. Swiss VAT 3.8%</span>
            <span>Prices subject to availability at confirmation</span>
          </div>
        </div>

        {/* Compact footer — thin gold + black rule */}
        <div className="px-12 pb-6">
          <div className="h-px w-full bg-gold" />
          <div className="mt-[3px] h-[2px] w-full bg-charcoal/80" />
          <div className="mt-2.5 flex items-center justify-between gap-4 text-[8.5px] uppercase tracking-[0.28em] text-charcoal/40">
            <span>Allocation List</span>
            <span className="text-gold">Private & Confidential</span>
          </div>
        </div>
      </div>
    </div>
  );
}
