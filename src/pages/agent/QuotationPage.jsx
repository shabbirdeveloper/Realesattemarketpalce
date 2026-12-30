import { useRooms } from "../../hooks/useRooms.js";
import { bathText, ensuiteText, floorFact } from "../../utils/rooms.js";
import { useEffect, useState } from "react";
import { useParams, Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Printer, BedDouble, Bath, Users, MapPin, Home } from "lucide-react";
import { getQuotation, createShareLink, chf } from "../../services/booking.js";
import { Share2 } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import { useAuth } from "../../context/AuthContext.jsx";
import { displayAddress } from "../../utils/address.js";
import QuotationPages from "../../components/v40/QuotationPages.jsx";
import { roomsSum } from "../../utils/bookings.js";

/** Print-ready A4 quotation (use browser "Save as PDF", like the brochures). */
const letterId = (i) => {
  let s = ""; i = Number(i);
  do { s = String.fromCharCode(65 + (i % 26)) + s; i = Math.floor(i / 26) - 1; } while (i >= 0);
  return s;
};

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
      .select("id,slug,property_code,bedrooms,bathrooms,max_guests,address,location,nearby_places(name,distance)")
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

  const rooms = useRooms((q?.quotation_items || []).map((i) => i.property_id));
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

          {/* Items — elegant residence rows */}
          <div className="px-6 py-6 sm:px-8">
            <div className="mb-4 flex items-center gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.35em] text-gold">
                  Selected Residences
                </p>
                <h2 className="font-serif text-xl font-bold text-charcoal">
                  {(q.quotation_items || []).length} propert{(q.quotation_items || []).length === 1 ? "y" : "ies"} · {nights(d.arrival, d.departure) ?? "—"} nights
                </h2>
                {Object.keys(pmap).length > 0 && <p className="mt-0.5 text-sm font-semibold text-charcoal/65">{roomsSum((q.quotation_items || []).map((i) => pmap[i.property_id] || {}))}</p>}
              </div>
              <div className="h-px flex-1 bg-gold/40" />
            </div>

            <div>
              {(q.quotation_items || [])
                .sort((a, b) => a.sort_order - b.sort_order)
                .map((it, idx) => {
                  const p = pmap[it.property_id] || {};
                  const plink = base && it.property_id
                    ? `${base}/property/${it.property_id}`
                    : p.slug ? `/property/${p.slug}` : null;
                  const autoGuests = p.bedrooms ?? it.guests ?? "—";
                  const code = p.property_code ||
                    `${(d.name || "Q").trim()[0].toUpperCase()}-${letterId(idx)}`;
                  const room = rooms[it.property_id], roomLine = [ensuiteText(room) && bathText(room), floorFact(room)?.line].filter(Boolean).join(" · ");
                  const Stat = ({ v, l }) => (
                    <div className="w-12 text-center">
                      <p className="font-serif text-lg font-bold leading-none text-charcoal">{v}</p>
                      <p className="mt-0.5 text-[8px] font-bold uppercase tracking-wider text-charcoal/40">{l}</p>
                    </div>
                  );
                  return (
                    <div key={it.id}
                      className="q-item flex items-center gap-4 border-b border-charcoal/10 py-3.5">
                      {/* photo */}
                      <div className="relative shrink-0">
                        {it.image_url && (
                          plink
                            ? <a href={plink}><img src={it.image_url} alt=""
                                className="h-[72px] w-[104px] rounded-xl object-cover" /></a>
                            : <img src={it.image_url} alt=""
                                className="h-[72px] w-[104px] rounded-xl object-cover" />
                        )}
                        <span className="absolute -left-1.5 -top-1.5 rounded-md bg-charcoal px-1.5 py-0.5 text-[10px] font-bold text-gold shadow">
                          {code}
                        </span>
                      </div>
                      {/* name / address / dates */}
                      <div className="min-w-0 flex-1">
                        <p className="font-serif text-[15px] font-bold leading-tight text-charcoal">
                          {plink
                            ? <a href={plink} className="hover:text-gold">{it.property_title}</a>
                            : it.property_title}
                        </p>
                        {(p.address || it.location) && (
                          <p className="mt-0.5 truncate text-[11px] text-charcoal/55">
                            {displayAddress(p.address, role === "admin") || it.location}
                          </p>
                        )}
                        <p className="mt-0.5 text-[11px] font-semibold text-charcoal/60">
                          {it.check_in} → {it.check_out}
                          {it.group_name && !`${it.group_name}`.toLowerCase().includes("entire")
                            ? ` · ${it.group_name}` : ""}
                        </p>
                        {roomLine && <p className="mt-0.5 text-[11px] text-charcoal/60">{roomLine}</p>}
                      </div>
                      {/* stats */}
                      <div className="hidden shrink-0 gap-1 sm:flex print:flex">
                        <Stat v={p.bedrooms ?? "—"} l="Beds" />
                        <Stat v={p.bathrooms ?? "—"} l="Baths" />
                        <Stat v={autoGuests} l="Guests" />
                      </div>
                      {/* distances */}
                      <div className="hidden w-24 shrink-0 text-[10px] leading-relaxed text-charcoal/55 sm:block print:block">
                        {p.congress && <p>Congress <b className="text-charcoal/75">{p.congress}</b>
                          {(() => { const km = parseFloat(String(p.congress).replace(",", ".")); if (!km) return null;
                            return <> · drive ≈{Math.max(1, Math.round(km * 2))} min · walk ≈{Math.max(1, Math.round(km * 12))} min</>; })()}
                        </p>}
                        {p.promenade && <p>Promenade <b className="text-charcoal/75">{p.promenade}</b></p>}
                      </div>
                      {/* amount */}
                      <div className="w-24 shrink-0 text-right">
                        {it.line_total_minor != null && it.show_price ? (
                          <>
                            <p className="font-serif text-lg font-bold leading-none text-charcoal">
                              {amt(it.line_total_minor)}
                            </p>
                            <p className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-charcoal/40">CHF</p>
                          </>
                        ) : (
                          <span className="rounded bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-600">PENDING</span>
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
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
        <QuotationPages q={q} pmap={pmap} />
      </div>
    </div>
  );
}
