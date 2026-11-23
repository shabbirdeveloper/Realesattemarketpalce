import { useEffect, useState } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Printer, BedDouble, Bath, Users, MapPin, Home } from "lucide-react";
import { getQuotation, createShareLink, chf } from "../../services/booking.js";
import { Share2 } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { displayAddress } from "../../utils/address.js";

/** Print-ready A4 quotation (use browser "Save as PDF", like the brochures). */
export default function QuotationPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const share = params.get("share"); // share token → clickable links in the PDF
  const base = share ? `${window.location.origin}/proposal/${share}` : null;
  const [q, setQ] = useState(null);
  const [err, setErr] = useState("");
  const [pmap, setPmap] = useState({});   // property_id -> details (beds/baths/address/congress)
  const { role } = useAuth();

  useEffect(() => { getQuotation(id).then(setQ).catch((e) => setErr(e.message)); }, [id]);

  useEffect(() => {
    const ids = [...new Set((q?.quotation_items || []).map((i) => i.property_id).filter(Boolean))];
    if (!ids.length) return;
    supabase
      .from("properties")
      .select("id,slug,bedrooms,bathrooms,max_guests,address,location,nearby_places(name,distance)")
      .in("id", ids)
      .then(({ data }) => {
        const m = {};
        (data || []).forEach((p) => {
          const congress = (p.nearby_places || []).find((n) =>
            (n.name || "").toLowerCase().includes("congress"));
          const promenade = (p.nearby_places || []).find((n) =>
            (n.name || "").toLowerCase().includes("promenade"));
          m[p.id] = { ...p, congress: congress?.distance || null,
                      promenade: promenade?.distance || null };
        });
        setPmap(m);
      });
  }, [q]);

  if (err) return <div className="p-8 text-red-600">{err}</div>;
  if (!q) return <div className="p-8 text-charcoal/50">Loading…</div>;

  const d = q.delegations || {};
  const amt = (m) => (m / 100).toLocaleString("en-US");
  const longDate = (d) =>
    d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
  const genStamp = (d) =>
    d ? `${longDate(d)} — ${new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : "";
  const nights = (a, b) => (a && b ? Math.round((new Date(b) - new Date(a)) / 86400000) : null);

  return (
    <div className="min-h-screen bg-cloud py-8 print:bg-white print:py-0">
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 0; }
          html, body { background: #fff !important; }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .q-page { width: 210mm; margin: 0 auto; }
          .q-item { break-inside: avoid; page-break-inside: avoid; }
          .q-total { break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>
      <div className="q-page mx-auto max-w-4xl px-4 print:max-w-none print:px-0">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Link to="/agent/quotations" className="inline-flex items-center gap-1.5 text-sm font-semibold text-charcoal/60 hover:text-gold">
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
          <div className="flex gap-2">
            <button
              onClick={async () => {
                try {
                  const token = await createShareLink(q.id, 30);
                  const url = `${window.location.origin}/proposal/${token}`;
                  await navigator.clipboard.writeText(url);
                  alert("Share link copied to clipboard:\n" + url);
                } catch (e) { alert(e.message); }
              }}
              className="btn-outline">
              <Share2 className="h-4 w-4" /> Share
            </button>
            <button onClick={() => window.print()} className="btn-gold">
              <Printer className="h-4 w-4" /> Open / Download PDF
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-soft print:rounded-none print:shadow-none">
          {/* Header band */}
          <div className="relative bg-charcoal px-8 py-6 text-white">
            <div className="absolute inset-x-0 bottom-0 h-1 bg-gold" />
            <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.35em] text-gold">
                  Private &amp; Confidential
                </p>
                <h1 className="mt-1 font-serif text-3xl font-bold uppercase tracking-wide">
                  Quotation
                </h1>
                {q.provisional && (
                  <p className="mt-2 inline-block rounded bg-gold px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-charcoal">
                    Provisional — prices pending
                  </p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-left text-sm sm:gap-x-10 sm:text-right">
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-white/50">No</p>
                  <p className="font-bold text-white">{q.number}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-white/50">Version</p>
                  <p className="font-bold text-white">v{q.version}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-white/50">Date</p>
                  <p className="font-bold text-white">{new Date(q.created_at).toLocaleDateString("en-GB")}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-white/50">Valid until</p>
                  <p className="font-bold text-white">{q.valid_until || "—"}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Parties */}
          <div className="grid grid-cols-1 gap-5 border-b border-charcoal/10 bg-cloud/60 px-8 py-6 sm:grid-cols-2">
            <div className="rounded-xl border border-gold/30 bg-white p-5 pl-6"
              style={{ borderLeft: "4px solid #B8924A" }}>
              <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-gold">Prepared for</p>
              <p className="mt-1.5 font-serif text-2xl font-bold capitalize text-charcoal">{d.name}</p>
              {(d.client_name || d.event_name) && (
                <p className="mt-0.5 text-sm font-semibold capitalize text-charcoal/65">
                  {[d.client_name, d.event_name].filter(Boolean).join(" · ")}
                </p>
              )}
              {d.arrival && (
                <div className="mt-2 space-y-0.5 text-[12px] font-semibold text-charcoal/75">
                  <p>Check-in: <b className="text-charcoal">{longDate(d.arrival)} — 4:00 PM</b></p>
                  <p>Check-out: <b className="text-charcoal">{longDate(d.departure)} — 10:00 AM</b></p>
                  <p>Total Stay: <b className="text-charcoal">{nights(d.arrival, d.departure) ?? "—"} Nights</b></p>
                </div>
              )}
              {d.arrival && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {d.total_guests && (
                    <span className="rounded-full bg-gold/15 px-3 py-1 text-[11px] font-bold text-gold">
                      {d.total_guests} guests
                    </span>
                  )}
                  {d.country && (
                    <span className="rounded-full bg-charcoal/5 px-3 py-1 text-[11px] font-bold capitalize text-charcoal/60">
                      {d.country}
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="rounded-xl border border-charcoal/10 bg-white p-5 pl-6 sm:text-right"
              style={{ borderRight: "4px solid #1A1A1A" }}>
              <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-charcoal/40">Your advisor</p>
              <p className="mt-1.5 font-serif text-2xl font-bold capitalize text-charcoal">{q.agents?.name}</p>
              {q.agents?.email && <p className="mt-0.5 text-sm font-semibold text-charcoal/65">{q.agents.email}</p>}
              {q.agents?.phone && <p className="text-sm font-semibold text-charcoal/65">{q.agents.phone}</p>}
            </div>
          </div>

          {/* Items — professional table */}
          <div className="overflow-x-auto px-4 py-6 sm:px-8">
            <table className="w-full min-w-[720px] table-fixed border-collapse text-[12px] print:min-w-0">
              <colgroup>
                <col style={{ width: "5%" }} />
                <col style={{ width: "34%" }} />
                <col style={{ width: "7%" }} />
                <col style={{ width: "7%" }} />
                <col style={{ width: "8%" }} />
                <col style={{ width: "12%" }} />
                <col style={{ width: "12%" }} />
                <col style={{ width: "15%" }} />
              </colgroup>
              <thead>
                <tr className="bg-charcoal text-left text-[10px] font-bold uppercase tracking-wider text-white">
                  <th className="border border-white/40 px-1 py-2.5 text-center">SN/ID</th>
                  <th className="border border-white/40 px-2.5 py-2.5"><span className="flex items-center gap-1.5"><Home className="h-4 w-4" />Property</span></th>
                  <th className="border border-white/40 px-2 py-2.5 text-center"><BedDouble className="mx-auto h-4 w-4" /><span className="mt-0.5 block">Beds</span></th>
                  <th className="border border-white/40 px-2 py-2.5 text-center"><Bath className="mx-auto h-4 w-4" /><span className="mt-0.5 block">Baths</span></th>
                  <th className="border border-white/40 px-2 py-2.5 text-center"><Users className="mx-auto h-4 w-4" /><span className="mt-0.5 block">Guests</span></th>
                  <th className="border border-white/40 px-2.5 py-2.5 text-center"><MapPin className="mx-auto h-4 w-4" /><span className="mt-0.5 block">Congress</span></th>
                  <th className="border border-white/40 px-2.5 py-2.5 text-center"><MapPin className="mx-auto h-4 w-4" /><span className="mt-0.5 block">Promenade</span></th>
                  <th className="border border-white/40 px-2.5 py-2.5 text-right">Amount<span className="block font-normal text-white/70">CHF</span></th>
                </tr>
              </thead>
              <tbody>
                {(q.quotation_items || [])
                  .sort((a, b) => a.sort_order - b.sort_order)
                  .map((it, idx) => {
                    const p = pmap[it.property_id] || {};
                    const plink = base && it.property_id
                      ? `${base}/property/${it.property_id}`
                      : p.slug ? `/property/${p.slug}` : null;
                    const autoGuests = p.bedrooms ?? it.guests ?? "—";
                    return (
                    <tr key={it.id} className="q-item align-top odd:bg-white even:bg-cloud/60">
                      <td className="border border-charcoal/15 px-2 py-2.5 text-center align-middle font-bold text-charcoal/60">
                        {idx + 1}
                      </td>
                      <td className="border border-charcoal/15 px-2.5 py-2.5">
                        {it.image_url && (
                          plink
                            ? <a href={plink}><img src={it.image_url} alt=""
                                className="mb-2 h-20 w-full cursor-pointer rounded object-cover" /></a>
                            : <img src={it.image_url} alt="" className="mb-2 h-20 w-full rounded object-cover" />
                        )}
                        <p className="font-bold uppercase leading-tight text-charcoal">
                          {plink
                            ? <a href={plink} className="hover:text-gold">{it.property_title}</a>
                            : it.property_title}
                        </p>
                        {(p.address || it.location) && (
                          <p className="mt-0.5 text-[11px] leading-snug text-charcoal/55">
                            {displayAddress(p.address, role === "admin") || it.location}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] font-semibold text-charcoal/70">
                          {it.check_in} → {it.check_out}
                        </p>
                        {base && it.property_id && (
                          <a href={`${base}/property/${it.property_id}`}
                            className="mt-1 block text-[11px] font-bold text-gold underline underline-offset-2">
                            View Property Details →
                          </a>
                        )}
                      </td>
                      <td className="border border-charcoal/15 px-2 py-2.5 text-center align-middle font-semibold">
                        {p.bedrooms ?? "—"}
                      </td>
                      <td className="border border-charcoal/15 px-2 py-2.5 text-center align-middle font-semibold">
                        {p.bathrooms ?? "—"}
                      </td>
                      <td className="border border-charcoal/15 px-2 py-2.5 text-center align-middle font-semibold">
                        {autoGuests}
                      </td>
                      <td className="border border-charcoal/15 px-2.5 py-2.5 text-center align-middle text-charcoal/70">
                        {p.congress || "—"}
                      </td>
                      <td className="border border-charcoal/15 px-2.5 py-2.5 text-center align-middle text-charcoal/70">
                        {p.promenade || "—"}
                      </td>
                      <td className="border border-charcoal/15 px-2 py-2.5 text-right align-middle font-bold">
                        {it.line_total_minor != null && it.show_price ? amt(it.line_total_minor) : <span className="text-[10px] font-bold text-amber-600">PENDING</span>}
                      </td>
                    </tr>
                  );})}
              </tbody>
            </table>
          </div>

          {/* Clustered surcharge (applied once at generation) */}
          {q.surcharge_minor > 0 && (
            <div className="flex items-center justify-between border-t border-charcoal/10 px-8 py-3 text-sm">
              <p className="font-semibold text-charcoal/70">
                Clustered accommodation surcharge ({Number(q.surcharge_pct)}%)
              </p>
              <p className="font-bold text-charcoal">+ {amt(q.surcharge_minor)}</p>
            </div>
          )}

          {/* Total */}
          <div className="q-total flex items-center justify-between bg-charcoal px-8 py-4 text-white">
            <p className="text-sm uppercase tracking-wide text-white/70">
              {q.provisional ? "Provisional total (CHF, pending items excluded)" : "Grand total (CHF)"}
            </p>
            <p className="font-serif text-2xl font-bold text-gold">
              {q.provisional && !q.total_minor ? "To be confirmed" : amt(q.total_minor)}
            </p>
          </div>
          {base && (
            <p className="px-8 pt-4 text-center text-sm">
              <a href={base} className="font-bold text-gold underline underline-offset-2">
                View Complete Selected Properties Online →
              </a>
            </p>
          )}
          <p className="px-8 py-4 text-right text-[11px] font-semibold text-charcoal/50">
            Quotation Generated On: {genStamp(q.created_at)}
          </p>
        </div>
      </div>
    </div>
  );
}
