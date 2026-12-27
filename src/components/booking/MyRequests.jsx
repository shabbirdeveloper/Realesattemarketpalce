import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { cdn } from "../../config/cloudinary.js";
import { chf } from "../../services/booking.js";
import { myRequests, answerOffer, cancelRequest } from "../../services/bookingRequests.js";
import { OPEN, notSetUp, requestError } from "../../utils/requests.js";
import { Countdown, GOLD, LINE, StatusPill, Timeline, day, nights, useServerNow } from "./parts.jsx";

/** Agent: requests and timed offers. Reloads by itself while something is open. */
export default function MyRequests({ agentId }) {
  const [rows, setRows] = useState(null), [busy, setBusy] = useState(""), [msg, setMsg] = useState(null), [ask, setAsk] = useState(""), [all, setAll] = useState(false);
  const load = useCallback(() => myRequests({ agentId }).then(setRows).catch((e) => { setRows((r) => r || []); if (!notSetUp(e)) setMsg({ bad: true, text: "Your requests could not be loaded." }); }), [agentId]);
  const open = (rows || []).some((r) => OPEN.includes(r.status));
  const now = useServerNow((rows || []).some((r) => r.status === "offered"));
  useEffect(() => { if (agentId) load(); }, [agentId, load]);
  useEffect(() => {
    if (!open) return undefined;
    const t = setInterval(() => { if (!document.hidden) load(); }, 30000);
    return () => clearInterval(t);
  }, [open, load]);

  const run = async (r, fn, done) => {
    setBusy(r.id); setMsg(null);
    try { const x = await fn(); setMsg(x === "expired" ? { bad: true, text: "The time to accept is over. Please send a new request or contact Rebook." } : { text: done }); }
    catch (e) { setMsg({ bad: true, text: requestError(e) }); }
    setAsk(""); await load(); setBusy("");
  };
  if (!rows?.length) return msg ? <p className="mb-6 text-sm text-red-600">{msg.text}</p> : null;
  const rank = { offered: 0, review: 1, awaiting_vendor: 1, pending: 1, accepted: 2 };
  const sorted = [...rows].sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3)), shown = all ? sorted : sorted.filter((r) => r.status in rank);
  const closed = rows.length - sorted.filter((r) => r.status in rank).length;

  return (
    <section className="mb-10" aria-label="Requests and offers">
      <h2 className="mb-3 font-heading text-[21px] font-bold tracking-[-.025em] text-charcoal">Requests and offers</h2>
      {msg && <p role="status" className={`mb-3 rounded-2xl px-4 py-3 text-sm font-semibold ${msg.bad ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>{msg.text}</p>}
      <ul className="space-y-3">
        {shown.map((r) => {
          const late = r.status === "offered" && new Date(r.offer_expires_at) <= now;
          return (
            <li key={r.id} className={`rounded-[24px] border bg-[#fcfbf7] p-4 ${r.status === "offered" && !late ? "border-gold" : "border-[#e0dbd0]"}`}>
              <div className="flex items-start gap-3.5">
                {r.photo ? <img src={cdn(r.photo, 300)} alt="" className="h-16 w-20 shrink-0 rounded-xl object-cover" /> : <span className="h-16 w-20 shrink-0 rounded-xl bg-mist" />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    {r.properties?.slug ? <Link to={`/property/${r.properties.slug}`} className="font-bold text-charcoal underline-offset-2 hover:underline">{r.property_title}</Link> : <b>{r.property_title}</b>}
                    <StatusPill status={r.status} late={late} />
                  </div>
                  <p className="mt-0.5 text-sm text-charcoal/65">{day(r.check_in)} to {day(r.check_out)} · {nights(r)} nights{r.guests ? ` · ${r.guests} guests` : ""}{r.delegations?.name ? ` · ${r.delegations.name}` : ""}</p>
                  <p className="text-xs text-charcoal/45">{r.reference}</p>
                </div>
              </div>
              {r.price_minor && ["offered", "accepted"].includes(r.status) && (
                <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 border-t border-[#e8e2d4] pt-3 text-sm">
                  <div><dt className="text-charcoal/55">Price for the stay</dt><dd className="text-lg font-bold">{chf(r.price_minor)}</dd></div>
                  {r.deposit_minor > 0 && <div><dt className="text-charcoal/55">Refundable deposit</dt><dd className="text-lg font-bold">{chf(r.deposit_minor)}</dd></div>}
                  {r.conditions && <div className="basis-full"><dt className="text-charcoal/55">Conditions</dt><dd className="whitespace-pre-wrap">{r.conditions}</dd></div>}
                </dl>
              )}
              {r.status === "offered" && (
                <div className="mt-3 space-y-3">
                  <Countdown until={r.offer_expires_at} from={r.offered_at} now={now} />
                  {!late && (ask === r.id ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="basis-full text-sm font-semibold">Reserve {r.property_title} for {chf(r.price_minor)}? The dates are then blocked for you.</span>
                      <button type="button" disabled={!!busy} className={GOLD} onClick={() => run(r, () => answerOffer(r.id, true), "Reserved. Rebook will prepare the contract.")}>Yes, reserve</button>
                      <button type="button" disabled={!!busy} className={LINE} onClick={() => setAsk("")}>Back</button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={!!busy} className={GOLD} onClick={() => setAsk(r.id)}>Accept offer</button>
                      <button type="button" disabled={!!busy} className={LINE} onClick={() => window.confirm("Reject this offer?") && run(r, () => answerOffer(r.id, false), "The offer was rejected.")}>Reject</button>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
                <Timeline log={r.booking_request_log} />
                {["pending", "awaiting_vendor", "review"].includes(r.status) && (
                  <button type="button" disabled={!!busy} onClick={() => window.confirm("Cancel this request?") && run(r, () => cancelRequest(r.id), "The request was cancelled.")}
                    className="py-1 text-sm font-semibold text-charcoal/55 underline underline-offset-2 hover:text-red-600">Cancel request</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {closed > 0 && <button type="button" onClick={() => setAll(!all)} className="mt-3 text-sm font-semibold text-[#765920] underline underline-offset-2">{all ? "Hide closed requests" : `Show ${closed} closed request${closed === 1 ? "" : "s"}`}</button>}
    </section>
  );
}
