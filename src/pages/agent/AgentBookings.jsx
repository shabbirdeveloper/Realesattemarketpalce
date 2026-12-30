import { useRooms } from "../../hooks/useRooms.js";
import { ensuiteText, floorFact } from "../../utils/rooms.js";
import { useEffect, useState } from "react";
import { CarIcon, WalkIcon } from "../../components/PropertyIcons.jsx";
import { CheckCircle2, FileText, XCircle, CreditCard, CalendarClock, KeyRound } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import {
  listBookings, cancelBooking, chf,
  setPaymentDeadline, recordPayment, markCheckIn, markCheckOut,
} from "../../services/booking.js";
import { getAllProperties } from "../../services/properties.js";
import { supabase } from "../../lib/supabase.js";
import { Link } from "react-router-dom";
import MyBookings from "../../components/v40/MyBookings.jsx";
import SpecGrid, { nearbyDistance, congressTravel } from "../../components/SpecGrid.jsx";

export default function AgentBookings({ admin = false }) {
  const { agent, loading: authLoading } = useAuth();
  const [rows, setRows] = useState(null);
  const [pmap, setPmap] = useState({});
  const rooms = useRooms((rows || []).flatMap((b) => (b.booking_items || []).map((i) => i.property_id)));
  async function onDeadline(b) {
    const date = window.prompt("Payment deadline (YYYY-MM-DD):", b.payment_deadline || "");
    if (!date) return;
    const applyInc = b.payment_deadline
      ? window.confirm("Apply the configured late-payment increase to this extension?")
      : false;
    const note = window.prompt("Note for the agent (optional):") || null;
    try { await setPaymentDeadline(b.id, date, note, applyInc); reload(); }
    catch (e) { alert("Error: " + (e.message || e)); }
  }

  async function onPayment(b) {
    // No online payment here — money is paid locally/cash. Admin simply
    // confirms it was received; the full outstanding amount is marked paid.
    const outstanding = b.total_minor - (b.payment_received_minor || 0);
    if (outstanding <= 0) return;
    if (!window.confirm(
      `Confirm payment received for ${b.reference} (${chf(outstanding)})?\nBooking will be marked as PAID.`)) return;
    const ref = window.prompt("Payment note / reference (optional — e.g. cash, bank):") || null;
    try { await recordPayment(b.id, outstanding, ref); reload(); }
    catch (e) { alert("Error: " + (e.message || e)); }
  }

  async function onCheckIn(b) {
    if (!window.confirm(`Record guest check-in for ${b.reference}?`)) return;
    try { await markCheckIn(b.id); reload(); } catch (e) { alert(e.message); }
  }

  async function onCheckOut(b) {
    if (!window.confirm(`Record guest check-out for ${b.reference}? This completes the stay.`)) return;
    try { await markCheckOut(b.id); reload(); } catch (e) { alert(e.message); }
  }

  const reload = () => {
    if (admin) listBookings().then(setRows).catch(() => setRows([]));
    else if (agent?.id) listBookings({ agentId: agent.id }).then(setRows).catch(() => setRows([]));
  };
  useEffect(() => { reload(); /* eslint-disable-next-line */ }, [agent?.id, admin]);

  useEffect(() => {
    const ids = [...new Set((rows || []).flatMap((b) =>
      (b.booking_items || []).map((i) => i.property_id)).filter(Boolean))];
    if (!ids.length) return;
    supabase
      .from("properties")
      .select("id,slug,bedrooms,bathrooms,max_guests,location,property_images(url,sort_order),nearby_places(type,name,distance)")
      .in("id", ids)
      .then(({ data }) => {
        const m = {};
        (data || []).forEach((p) => {
          const img = (p.property_images || [])
            .sort((a, b) => a.sort_order - b.sort_order)[0]?.url;
          m[p.id] = { ...p, img };
        });
        setPmap(m);
      });
  }, [rows]);

  async function onCancel(b) {
    if (!window.confirm(`Cancel booking ${b.reference}? Dates will be released.`)) return;
    try { await cancelBooking(b.id); reload(); }
    catch (e) { alert("Error: " + (e.message || e)); }
  }

  if (!admin && !authLoading && !agent)
    return <div className="p-8"><div className="card-luxe p-10 text-center text-charcoal/60">
      Agent profile not found — please ask the admin to approve your account.</div></div>;
  if (!rows) return <div className="p-8 text-charcoal/50">Loading…</div>;

  /* bookings confirmed directly by the admin (before contracts were made here) stay as they are */
  const list = rows.length === 0 ? (admin ? <div className="card-luxe p-10 text-center text-charcoal/55">No bookings yet.</div> : null) : (
        <div className="space-y-4">
          {rows.map((b) => (
            <div key={b.id} className="card-luxe overflow-hidden">
              <div className="flex flex-wrap items-center gap-2 border-b border-charcoal/[0.06] bg-cloud px-4 py-3 sm:gap-3 sm:px-5">
                <CheckCircle2 className="h-5 w-5 text-gold" />
                <span className="font-bold text-charcoal">{b.reference}</span>
                {admin && b.agents?.name && (
                  <span className="text-sm text-charcoal/55">Agent: {b.agents.name}</span>
                )}
                {b.delegations?.name && (
                  <span className="text-sm text-charcoal/55">· {b.delegations.name}</span>
                )}
                <span className="flex-1" />
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                  b.status === "Confirmed" ? "bg-emerald-50 text-emerald-700"
                  : b.status === "CheckedOut" ? "bg-charcoal text-white" : "bg-red-50 text-red-600"}`}>
                  {b.status}
                </span>
                <span className="font-serif text-lg font-bold text-charcoal">{chf(b.total_minor)}</span>
                {admin && b.status === "Confirmed" && (
                  <button onClick={() => onCancel(b)}
                    className="flex items-center gap-1 rounded-full border border-red-200 px-3 py-1 text-xs font-bold text-red-600 hover:bg-red-50">
                    <XCircle className="h-3.5 w-3.5" /> Cancel
                  </button>
                )}
              </div>

              {/* Payment & stay status */}
              <div className="flex flex-wrap items-center gap-2 border-b border-charcoal/[0.06] px-4 py-2.5 text-xs font-bold sm:px-5">
                <span className={`rounded-full px-3 py-1 ${
                  b.payment_status === "paid" ? "bg-emerald-50 text-emerald-700"
                  : b.payment_status === "partial" ? "bg-amber-50 text-amber-600"
                  : "bg-cloud text-charcoal/60"}`}>
                  {b.payment_status === "paid" ? "✓ Paid"
                    : b.payment_status === "partial"
                      ? `Partial · ${chf(b.payment_received_minor || 0)} received`
                      : "Reserved — awaiting payment"}
                </span>
                {b.payment_deadline && b.payment_status !== "paid" && (
                  <span className="rounded-full bg-red-50 px-3 py-1 text-red-600">
                    Pay by {b.payment_deadline}
                  </span>
                )}
                {b.checked_in_at && !b.checked_out_at && (
                  <span className="rounded-full bg-gold/10 px-3 py-1 text-gold">Checked-in</span>
                )}
                {b.checked_out_at && (
                  <span className="rounded-full bg-charcoal px-3 py-1 text-white">Checked-out</span>
                )}
                {admin && (
                  <>
                    <span className="flex-1" />
                    {b.status !== "Cancelled" && b.payment_status !== "paid" && (
                      <>
                        <button onClick={() => onDeadline(b)}
                          className="flex items-center gap-1 rounded-full border border-charcoal/15 px-3 py-1 hover:border-gold hover:text-gold">
                          <CalendarClock className="h-3.5 w-3.5" />
                          {b.payment_deadline ? "Extend Deadline" : "Set Deadline"}
                        </button>
                        <button onClick={() => onPayment(b)}
                          className="flex items-center gap-1 rounded-full bg-charcoal px-3 py-1 text-white hover:bg-gold">
                          <CreditCard className="h-3.5 w-3.5" /> Payment Received
                        </button>
                      </>
                    )}
                    {b.status === "Confirmed" && b.payment_status === "paid" && !b.checked_in_at && (
                      <button onClick={() => onCheckIn(b)}
                        className="flex items-center gap-1 rounded-full bg-charcoal px-3 py-1 text-white hover:bg-gold">
                        <KeyRound className="h-3.5 w-3.5" /> Check-in
                      </button>
                    )}
                    {b.status === "Confirmed" && b.checked_in_at && !b.checked_out_at && (
                      <button onClick={() => onCheckOut(b)}
                        className="flex items-center gap-1 rounded-full border border-charcoal/15 px-3 py-1 hover:border-gold hover:text-gold">
                        <KeyRound className="h-3.5 w-3.5" /> Check-out
                      </button>
                    )}
                  </>
                )}
              </div>
              <div className="divide-y divide-charcoal/[0.06]">
                {(b.booking_items || []).map((it) => {
                  const p = pmap[it.property_id] || {};
                  const prom = nearbyDistance(p.nearby_places, "promenade");
                  const cong = nearbyDistance(p.nearby_places, "congress");
                  return (
                    <div key={it.id} className="px-5 py-3 text-sm">
                      <div className="flex flex-wrap items-center gap-3">
                        {p.img && (
                          p.slug
                            ? <Link to={`/property/${p.slug}`}>
                                <img loading="lazy" src={p.img} alt="" className="h-14 w-20 shrink-0 rounded-lg object-cover" />
                              </Link>
                            : <img loading="lazy" src={p.img} alt="" className="h-14 w-20 shrink-0 rounded-lg object-cover" />
                        )}
                        <div className="min-w-0 flex-1">
                          {p.slug ? (
                            <Link to={`/property/${p.slug}`}
                              className="font-bold text-charcoal hover:text-gold">
                              {it.property_title}
                            </Link>
                          ) : (
                            <span className="font-bold text-charcoal">{it.property_title}</span>
                          )}
                          <p className="text-xs text-charcoal/50">
                            {p.location || ""}
                            {it.units > 1 ? ` · ${it.units} units` : ""}
                            {it.group_name ? ` · ${it.group_name}` : ""}
                          </p>
                        </div>
                        <span className="font-bold text-charcoal">{chf(it.line_total_minor)}</span>
                      </div>
                      <SpecGrid className="mt-3" rows={[
                        [
                          { label: "Check-in", icon: CalendarClock, value: it.check_in },
                          { label: "Check-out", icon: CalendarClock, value: it.check_out },
                        ],
                        [
                          p.bedrooms != null && { label: "Bedrooms", value: p.bedrooms },
                          p.bathrooms != null && { label: "Bathrooms", value: ensuiteText(rooms[it.property_id]) ? `${p.bathrooms} (${ensuiteText(rooms[it.property_id])})` : p.bathrooms },
                          floorFact(rooms[it.property_id]) && { label: floorFact(rooms[it.property_id]).label, value: floorFact(rooms[it.property_id]).value },
                          (it.guests || p.max_guests) && { label: "Max Guests", value: it.guests || p.max_guests },
                        ],
                        [
                          { label: "Promenade", value: prom },
                          { label: "Congress Center", value: cong },
                        ],
                        [
                          { label: "Drive to Congress", icon: CarIcon, value: congressTravel(cong)?.drive },
                          { label: "Walk to Congress", icon: WalkIcon, value: congressTravel(cong)?.walk },
                        ],
                      ]} />
                    </div>
                  );
                })}
              </div>
              {(b.invoices || []).map((inv) => (
                <div key={inv.id} className="flex items-center gap-2 border-t border-charcoal/[0.06] px-5 py-2.5 text-sm">
                  <FileText className="h-4 w-4 text-gold" />
                  <span className="font-semibold">{inv.number}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    inv.status === "Paid" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-600"}`}>
                    {inv.status}
                  </span>
                  <span className="flex-1" />
                  <span>{chf(inv.total_minor)}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
  );
  if (!admin) return <MyBookings agentId={agent?.id}>{list && <section className="mt-12"><h2 className="mb-4 text-[21px]">Confirmed bookings</h2>{list}</section>}</MyBookings>;
  return (
    <div className="p-6 lg:p-8">
      <h1 className="mb-6 font-serif text-2xl font-bold text-charcoal">All Bookings</h1>
      {list}
    </div>
  );
}
