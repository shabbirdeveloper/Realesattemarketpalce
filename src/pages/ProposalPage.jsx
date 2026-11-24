import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { MapPin, Users, Calendar, BedDouble, Printer, Star, Check, X, RefreshCw } from "lucide-react";
import Logo from "../components/Logo.jsx";
import { getProposal, clientRespond, chf } from "../services/booking.js";

/**
 * Private delegation proposal — opened via secure one-time link, no login.
 * Shows ONLY the properties snapshotted into the shared quotation.
 */
export default function ProposalPage() {
  const { token } = useParams();
  const [p, setP] = useState(undefined);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState(null); // local echo of decision

  const respond = async (action) => {
    const labels = {
      accepted: "Accept this proposal?",
      rejected: "Reject this proposal?",
      changes_requested: "Request changes / alternative properties?",
    };
    if (!window.confirm(labels[action])) return;
    setBusy(action);
    try {
      await clientRespond(token, action, comment || null);
      setDone(action);
    } catch (e) {
      alert("Could not submit your response. Please try again or contact your advisor.");
    }
    setBusy("");
  };

  useEffect(() => {
    // noindex for shared private pages
    const meta = document.createElement("meta");
    meta.name = "robots"; meta.content = "noindex,nofollow";
    document.head.appendChild(meta);
    getProposal(token).then(setP).catch(() => setP(null));
    return () => meta.remove();
  }, [token]);

  if (p === undefined)
    return <div className="flex min-h-screen items-center justify-center bg-charcoal text-white/60">Opening proposal…</div>;

  if (!p)
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-charcoal px-6 text-center">
        <p className="text-xs uppercase tracking-[0.3em] text-gold">SwissProperty</p>
        <h1 className="mt-3 font-serif text-2xl font-bold text-white">This proposal link is invalid or has expired</h1>
        <p className="mt-2 max-w-md text-sm text-white/60">
          Please contact your SwissProperty advisor to receive a fresh link.
        </p>
      </div>
    );

  const d = p.delegation || {};
  const nights = (a, b) => (a && b ? Math.round((new Date(b) - new Date(a)) / 86400000) : null);

  return (
    <div className="min-h-screen bg-cloud print:bg-white">
      {/* Hero */}
      <header className="relative bg-charcoal px-6 py-14 text-center text-white">
        <div className="absolute inset-x-0 bottom-0 h-1 bg-gold" />
        <div className="mx-auto flex max-w-3xl flex-col items-center">
          <Logo light />
          <p className="mt-6 text-xs uppercase tracking-[0.35em] text-gold">Private Proposal</p>
          <h1 className="mt-3 font-serif text-3xl font-bold uppercase sm:text-4xl">{d.name}</h1>
          <div className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-1 text-sm text-white/75">
            {d.event && <span className="flex items-center gap-1.5"><Star className="h-4 w-4 text-gold" />{d.event}</span>}
            {d.arrival && <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4 text-gold" />{d.arrival} → {d.departure}</span>}
            {d.guests && <span className="flex items-center gap-1.5"><Users className="h-4 w-4 text-gold" />{d.guests} guests</span>}
          </div>
          {p.provisional && (
            <p className="mt-4 rounded bg-gold px-3 py-1 text-xs font-bold uppercase text-charcoal">
              Provisional — some prices pending
            </p>
          )}
        </div>
      </header>

      {/* Properties */}
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        {(p.items || []).map((it, i) => (
          <div key={i} className="overflow-hidden rounded-2xl bg-white shadow-soft" style={{ breakInside: "avoid" }}>
            {it.image && <img src={it.image} alt="" className="h-56 w-full object-cover" />}
            <div className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-serif text-xl font-bold uppercase text-charcoal">{it.title}</h2>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-charcoal/55">
                    <MapPin className="h-4 w-4 text-gold" />{it.location}{it.group ? ` · ${it.group}` : ""}
                  </p>
                </div>
                {it.line_total_minor != null ? (
                  <div className="text-right">
                    <p className="font-serif text-xl font-bold text-charcoal">{chf(it.line_total_minor)}</p>
                    <p className="text-[11px] text-charcoal/45">{chf(it.unit_price_minor)} / {it.basis}</p>
                  </div>
                ) : (
                  <span className="rounded bg-charcoal/5 px-3 py-1 text-xs font-bold text-charcoal/50">PRICE ON REQUEST</span>
                )}
              </div>
              <div className="mt-4 flex flex-wrap gap-4 text-sm text-charcoal/60">
                {it.check_in && (
                  <span className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-gold" />
                    {it.check_in} → {it.check_out}
                    {nights(it.check_in, it.check_out) ? ` (${nights(it.check_in, it.check_out)} nights)` : ""}
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <BedDouble className="h-4 w-4 text-gold" />{it.units} unit{it.units > 1 ? "s" : ""}
                  {it.capacity ? ` · sleeps ${it.capacity} each` : ""}
                </span>
                {it.guests && <span className="flex items-center gap-1.5"><Users className="h-4 w-4 text-gold" />{it.guests} guests</span>}
              </div>
              {it.property_id && (
                <Link
                  to={`/proposal/${token}/property/${it.property_id}`}
                  className="btn-outline mt-5 px-5 py-2.5 text-sm"
                >
                  View Property Details
                </Link>
              )}
            </div>
          </div>
        ))}

        {/* Summary */}
        <div className="overflow-hidden rounded-2xl bg-charcoal text-white shadow-soft">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-6">
            <div>
              <p className="text-xs uppercase tracking-wide text-white/60">
                Proposal {p.number} · v{p.version}
                {p.valid_until ? ` · valid until ${p.valid_until}` : ""}
              </p>
              <p className="mt-1 text-sm text-white/75">
                {p.provisional ? "Provisional total (pending items excluded)" : "Total"}
              </p>
            </div>
            <p className="font-serif text-3xl font-bold text-gold">{chf(p.total_minor)}</p>
          </div>
          {p.agent?.name && (
            <div className="flex flex-wrap items-center gap-3 border-t border-white/10 px-6 py-4 text-sm text-white/80">
              {p.agent.avatar && <img src={p.agent.avatar} alt="" className="h-10 w-10 rounded-full object-cover" />}
              <span>Your advisor: <b className="text-white">{p.agent.name}</b></span>
              {p.agent.phone && <span>· {p.agent.phone}</span>}
              {p.agent.email && <span>· {p.agent.email}</span>}
            </div>
          )}
        </div>

        {/* Client decision */}
        <div className="overflow-hidden rounded-2xl bg-white p-6 shadow-soft print:hidden">
          {(done || p.client_status !== "pending") ? (
            <div className="text-center">
              {(done || p.client_status) === "accepted" && (
                <p className="font-serif text-xl font-bold text-emerald-700">
                  ✓ Proposal accepted — thank you!
                </p>
              )}
              {(done || p.client_status) === "rejected" && (
                <p className="font-serif text-xl font-bold text-red-600">
                  Proposal declined
                </p>
              )}
              {(done || p.client_status) === "changes_requested" && (
                <p className="font-serif text-xl font-bold text-amber-600">
                  Changes requested
                </p>
              )}
              <p className="mt-2 text-sm text-charcoal/55">
                Your advisor has been notified and will follow up shortly.
              </p>
            </div>
          ) : (
            <>
              <p className="text-center font-serif text-lg font-bold text-charcoal">
                Your decision
              </p>
              <textarea
                rows="2"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Optional comment for your advisor…"
                className="mt-3 w-full rounded-xl border border-charcoal/15 bg-cloud px-4 py-3 text-sm outline-none focus:border-gold"
              />
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <button disabled={!!busy} onClick={() => respond("accepted")}
                  className="btn justify-center bg-charcoal py-3.5 text-white hover:bg-gold">
                  <Check className="h-5 w-5" /> Accept Proposal
                </button>
                <button disabled={!!busy} onClick={() => respond("changes_requested")}
                  className="btn-outline justify-center py-3.5">
                  <RefreshCw className="h-4 w-4" /> Request Alternative
                </button>
                <button disabled={!!busy} onClick={() => respond("rejected")}
                  className="btn justify-center border border-red-200 bg-red-50 py-3.5 text-red-600 hover:bg-red-500 hover:text-white">
                  <X className="h-5 w-5" /> Reject
                </button>
              </div>
            </>
          )}
        </div>

        <div className="pt-2 text-center print:hidden">
          <button onClick={() => window.print()} className="btn-outline">
            <Printer className="h-4 w-4" /> Download PDF
          </button>
          <p className="mt-4 text-[11px] text-charcoal/40">
            This private proposal was prepared by SwissProperty. Prices are subject to availability at confirmation.
          </p>
        </div>
      </main>
    </div>
  );
}
