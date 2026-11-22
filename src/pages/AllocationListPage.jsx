import { useEffect, useState } from "react";
import { Printer } from "lucide-react";

const WORDS = { 0: "Studio / Other", 1: "One bedroom", 2: "Two bedrooms", 3: "Three bedrooms",
  4: "Four bedrooms", 5: "Five bedrooms", 6: "Six bedrooms", 7: "Seven bedrooms" };

/**
 * Admin "Allocation List" — reference-style A4 PDF table.
 * Data arrives via sessionStorage from the Property Directory.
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

  // group by bedroom count, ascending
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
          @page { size: A4 portrait; margin: 12mm; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .al-row { break-inside: avoid; page-break-inside: avoid; }
          .al-head { break-after: avoid; }
        }
        .al-table { border-collapse: collapse; width: 100%; font-size: 12px; }
        .al-table th { background: #e9b8b8; border: 1px solid #333; padding: 6px 8px; text-align: left; font-weight: 700; }
        .al-table td { border: 1px solid #333; padding: 6px 8px; vertical-align: top; }
        .al-link { color: #1a56db; text-decoration: underline; font-weight: 600; }
      `}</style>

      <div className="mx-auto max-w-4xl bg-white p-8 shadow-soft print:max-w-none print:p-0 print:shadow-none">
        <div className="mb-4 flex items-start justify-between print:hidden">
          <span />
          <button onClick={() => window.print()} className="btn-gold">
            <Printer className="h-4 w-4" /> Print / Save as PDF
          </button>
        </div>

        <h1 className="text-xl font-bold text-charcoal">{data.title || "Allocation List"}</h1>

        {beds.map((b) => (
          <div key={b} className="mt-5">
            <h2 className="al-head mb-1 text-base font-bold text-charcoal">
              {WORDS[b] || `${b} bedrooms`}
            </h2>
            <table className="al-table">
              <thead>
                <tr>
                  <th style={{ width: "19%" }}>Address incl. Hyperlink for pictures</th>
                  <th style={{ width: "8%" }}>Bedroom</th>
                  <th style={{ width: "13%" }}>Distance to Congress Center</th>
                  <th style={{ width: "30%" }}>Description</th>
                  <th style={{ width: "15%" }}>Rental dates</th>
                  <th style={{ width: "15%" }}>Price CHF</th>
                </tr>
              </thead>
              <tbody>
                {groups[b].map((r, i) => (
                  <tr key={i} className="al-row">
                    <td>
                      {r.link
                        ? <a href={r.link} className="al-link">{r.title}</a>
                        : <b>{r.title}</b>}
                    </td>
                    <td style={{ textAlign: "center" }}>{r.bedrooms || "—"}</td>
                    <td>{r.congress || "—"}</td>
                    <td>{r.description || "—"}</td>
                    <td>{data.dates || "—"}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {r.price && r.price !== "Price on request" ? r.price : "on request"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

        <p className="mt-3 text-xs text-charcoal/60">excl. Swiss VAT 3.8%</p>
        <p className="mt-6 text-center text-[10px] text-charcoal/40">
          SwissProperty · swisproperty.vercel.app
        </p>
      </div>
    </div>
  );
}
