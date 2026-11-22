import { useEffect, useState } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Printer } from "lucide-react";
import { getQuotation, chf } from "../../services/booking.js";

/** Print-ready A4 quotation (use browser "Save as PDF", like the brochures). */
export default function QuotationPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const share = params.get("share"); // share token → clickable links in the PDF
  const base = share ? `${window.location.origin}/proposal/${share}` : null;
  const [q, setQ] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => { getQuotation(id).then(setQ).catch((e) => setErr(e.message)); }, [id]);

  if (err) return <div className="p-8 text-red-600">{err}</div>;
  if (!q) return <div className="p-8 text-charcoal/50">Loading…</div>;

  const d = q.delegations || {};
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
      <div className="q-page mx-auto max-w-3xl px-4 print:max-w-none print:px-0">
        <div className="mb-4 flex items-center justify-between print:hidden">
          <Link to="/agent/quotations" className="inline-flex items-center gap-1.5 text-sm font-semibold text-charcoal/60 hover:text-gold">
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
          <button onClick={() => window.print()} className="btn-gold">
            <Printer className="h-4 w-4" /> Print / Save as PDF
          </button>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-soft print:rounded-none print:shadow-none">
          {/* Header band */}
          <div className="relative bg-charcoal px-8 py-8 text-white">
            <div className="absolute inset-x-0 bottom-0 h-1 bg-gold" />
            <p className="text-xs uppercase tracking-[0.3em] text-gold">SwissProperty</p>
            <h1 className="mt-2 font-serif text-3xl font-bold uppercase">Quotation</h1>
            <div className="mt-4 flex flex-wrap gap-x-8 gap-y-1 text-sm text-white/80">
              <span>No: <b className="text-white">{q.number}</b></span>
              <span>Version: <b className="text-white">v{q.version}</b></span>
              <span>Date: <b className="text-white">{new Date(q.created_at).toLocaleDateString("en-GB")}</b></span>
              {q.valid_until && <span>Valid until: <b className="text-white">{q.valid_until}</b></span>}
            </div>
            {q.provisional && (
              <p className="mt-3 inline-block rounded bg-gold px-3 py-1 text-xs font-bold uppercase tracking-wide text-charcoal">
                Provisional — prices pending
              </p>
            )}
          </div>

          {/* Parties */}
          <div className="grid grid-cols-1 gap-6 border-b border-charcoal/10 px-8 py-6 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-charcoal/40">Prepared for</p>
              <p className="mt-1 font-serif text-lg font-bold text-charcoal">{d.name}</p>
              {d.client_name && <p className="text-sm text-charcoal/60">{d.client_name}</p>}
              {d.event_name && <p className="text-sm text-charcoal/60">{d.event_name}</p>}
              {d.arrival && <p className="text-sm text-charcoal/60">{d.arrival} → {d.departure}{d.total_guests ? ` · ${d.total_guests} guests` : ""}</p>}
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] font-bold uppercase tracking-wide text-charcoal/40">Your advisor</p>
              <p className="mt-1 font-serif text-lg font-bold text-charcoal">{q.agents?.name}</p>
              {q.agents?.email && <p className="text-sm text-charcoal/60">{q.agents.email}</p>}
              {q.agents?.phone && <p className="text-sm text-charcoal/60">{q.agents.phone}</p>}
            </div>
          </div>

          {/* Items */}
          <div className="divide-y divide-charcoal/10">
            {(q.quotation_items || []).sort((a, b) => a.sort_order - b.sort_order).map((it) => (
              <div key={it.id} className="q-item flex gap-4 px-8 py-5">
                {it.image_url && (
                  <img src={it.image_url} alt="" className="h-20 w-28 shrink-0 rounded-lg object-cover" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-serif font-bold uppercase text-charcoal">{it.property_title}</p>
                  <p className="text-sm text-charcoal/55">
                    {it.location}{it.group_name ? ` · ${it.group_name}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-charcoal/50">
                    {it.check_in} → {it.check_out}
                    {nights(it.check_in, it.check_out) ? ` · ${nights(it.check_in, it.check_out)} nights` : ""}
                    · {it.units} unit{it.units > 1 ? "s" : ""}
                    {it.capacity ? ` · sleeps ${it.capacity}/unit` : ""}
                    {it.guests ? ` · ${it.guests} guests` : ""}
                  </p>
                  {base && it.property_id && (
                    <a href={`${base}/property/${it.property_id}`}
                      className="mt-1 inline-block text-xs font-bold text-gold underline underline-offset-2">
                      View Property Details →
                    </a>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  {it.line_total_minor != null && it.show_price ? (
                    <>
                      <p className="font-serif text-lg font-bold text-charcoal">{chf(it.line_total_minor)}</p>
                      <p className="text-[11px] text-charcoal/45">{chf(it.unit_price_minor)} / {it.basis}</p>
                    </>
                  ) : (
                    <p className="rounded bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-600">PRICE PENDING</p>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Total */}
          <div className="q-total flex items-center justify-between bg-charcoal px-8 py-6 text-white">
            <p className="text-sm uppercase tracking-wide text-white/70">
              {q.provisional ? "Provisional total (pending items excluded)" : "Grand total"}
            </p>
            <p className="font-serif text-3xl font-bold text-gold">
              {q.provisional && !q.total_minor ? "To be confirmed" : chf(q.total_minor)}
            </p>
          </div>
          {base && (
            <p className="px-8 pt-4 text-center text-sm">
              <a href={base} className="font-bold text-gold underline underline-offset-2">
                View Complete Selected Properties Online →
              </a>
            </p>
          )}
          <p className="px-8 py-4 text-center text-[11px] text-charcoal/40">
            SwissProperty · swisproperty.vercel.app · This quotation is valid until {q.valid_until || "further notice"} and subject to availability at the time of confirmation.
          </p>
          {!base && (
            <p className="px-8 pb-4 text-center text-[11px] text-amber-600 print:hidden">
              Tip: pehle Share Link banayen, phir "PDF with links" kholen — tab PDF ke andar har property ka clickable link hoga.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
