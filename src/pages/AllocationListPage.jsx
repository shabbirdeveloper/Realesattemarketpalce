import { useEffect, useState } from "react";
import { Printer } from "lucide-react";

const WORDS = { 0: "Studios & Others", 1: "One Bedroom", 2: "Two Bedrooms", 3: "Three Bedrooms",
  4: "Four Bedrooms", 5: "Five Bedrooms", 6: "Six Bedrooms", 7: "Seven Bedrooms" };

/**
 * Allocation List — premium SwissProperty A4 PDF.
 * Data arrives via sessionStorage from the Admin Property Directory.
 */
export default function AllocationListPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    try { setData(JSON.parse(sessionStorage.getItem("sp_allocation") || "null")); }
    catch { setData(null); }
  }, []);

  if (!data || !data.rows?.length)
    return (
      <div className="flex min-h-screen items-center justify-center bg-cloud p-6 text-center text-charcoal/55">
        Koi selection nahi mili — Admin → Property Table se properties select kar ke
        "Allocation PDF" dabayen.
      </div>
    );

  const groups = {};
  data.rows.forEach((r) => {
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
        .al-table { border-collapse: separate; border-spacing: 0; width: 100%; font-size: 11.5px; }
        .al-table th {
          background: #1a1a1a; color: #fff; padding: 9px 10px; text-align: left;
          font-weight: 700; font-size: 9.5px; letter-spacing: .08em; text-transform: uppercase;
        }
        .al-table th:first-child { border-radius: 10px 0 0 0; }
        .al-table th:last-child  { border-radius: 0 10px 0 0; }
        .al-table td {
          padding: 9px 10px; vertical-align: top;
          border-bottom: 1px solid rgba(26,26,26,.08);
        }
        .al-table tr:nth-child(even) td { background: #faf8f5; }
        .al-table tr:last-child td { border-bottom: 2px solid #B8924A; }
        .al-link { color: #B8924A; font-weight: 700; text-decoration: underline; text-underline-offset: 2px; }
      `}</style>

      <div className="al-page mx-auto max-w-4xl overflow-hidden rounded-2xl bg-white shadow-soft">
        {/* Toolbar (screen only) */}
        <div className="flex justify-end p-4 print:hidden">
          <button onClick={() => window.print()} className="btn-gold">
            <Printer className="h-4 w-4" /> Print / Save as PDF
          </button>
        </div>

        {/* Premium header band */}
        <div className="relative bg-charcoal px-10 py-9 text-white">
          <div className="absolute inset-x-0 bottom-0 h-1 bg-gold" />
          <p className="text-[10px] uppercase tracking-[0.35em] text-gold">
            SwissProperty · Premium Real Estate
          </p>
          <h1 className="mt-2 font-serif text-3xl font-bold uppercase">
            {data.title || "Allocation List"}
          </h1>
          <div className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-sm text-white/75">
            {data.dates && <span>Rental dates: <b className="text-white">{data.dates}</b></span>}
            <span>Properties: <b className="text-white">{data.rows.length}</b></span>
            <span>Issued: <b className="text-white">{new Date().toLocaleDateString("en-GB")}</b></span>
          </div>
        </div>

        <div className="px-10 py-7">
          {beds.map((b) => (
            <div key={b} className="al-section mb-7">
              <div className="al-sechead mb-2.5 flex items-center gap-3">
                <h2 className="font-serif text-lg font-bold uppercase tracking-wide text-charcoal">
                  {WORDS[b] || `${b} Bedrooms`}
                </h2>
                <span className="h-px flex-1 bg-gold/50" />
                <span className="rounded-full bg-gold/10 px-2.5 py-0.5 text-[10px] font-bold text-gold">
                  {groups[b].length}
                </span>
              </div>

              <table className="al-table">
                <thead>
                  <tr>
                    <th style={{ width: "22%" }}>Address · Click for Pictures</th>
                    <th style={{ width: "7%" }}>Beds</th>
                    <th style={{ width: "15%" }}>Distance to Congress</th>
                    <th style={{ width: "29%" }}>Description</th>
                    <th style={{ width: "13%" }}>Rental Dates</th>
                    <th style={{ width: "14%", textAlign: "right" }}>Price CHF</th>
                  </tr>
                </thead>
                <tbody>
                  {groups[b].map((r, i) => (
                    <tr key={i} className="al-row">
                      <td>
                        {r.link
                          ? <a href={r.link} className="al-link">{r.title}</a>
                          : <b className="text-charcoal">{r.title}</b>}
                      </td>
                      <td style={{ textAlign: "center" }}>{r.bedrooms || "—"}</td>
                      <td className="text-charcoal/70">{r.congress || "—"}</td>
                      <td className="text-charcoal/70">{r.description || "—"}</td>
                      <td className="whitespace-nowrap text-charcoal/70">{data.dates || "—"}</td>
                      <td className="whitespace-nowrap text-right font-bold text-charcoal">
                        {r.price && r.price !== "Price on request" ? r.price : "on request"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

          <div className="mt-2 flex items-center justify-between border-t border-charcoal/10 pt-3">
            <p className="text-[10.5px] text-charcoal/50">excl. Swiss VAT 3.8%</p>
            <p className="text-[10.5px] text-charcoal/40">
              SwissProperty · swisproperty.vercel.app · Prices subject to availability at confirmation
            </p>
          </div>
        </div>

        {/* Footer band */}
        <div className="flex items-center justify-between bg-charcoal px-10 py-4 text-[10px] uppercase tracking-[0.25em] text-white/60">
          <span>SwissProperty</span>
          <span className="text-gold">Private & Confidential</span>
        </div>
      </div>
    </div>
  );
}
