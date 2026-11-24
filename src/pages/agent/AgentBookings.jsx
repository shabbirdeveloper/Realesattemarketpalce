import { useEffect, useState } from "react";
import { CheckCircle2, FileText, XCircle } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { listBookings, cancelBooking, chf } from "../../services/booking.js";
import { getAllProperties } from "../../services/properties.js";
import { supabase } from "../../lib/supabase.js";
import { Link } from "react-router-dom";

export default function AgentBookings({ admin = false }) {
  const { agent, loading: authLoading } = useAuth();
  const [rows, setRows] = useState(null);
  const [pmap, setPmap] = useState({});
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
      .select("id,slug,bedrooms,bathrooms,location,property_images(url,sort_order)")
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

  return (
    <div className="p-6 lg:p-8">
      <h1 className="mb-6 font-serif text-2xl font-bold text-charcoal">
        {admin ? "All Bookings" : "My Bookings"}
      </h1>
      {rows.length === 0 ? (
        <div className="card-luxe p-10 text-center text-charcoal/55">No bookings yet.</div>
      ) : (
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
                  b.status === "Confirmed" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>
                  {b.status}
                </span>
                <span className="font-serif text-lg font-bold text-charcoal">{chf(b.total_minor)}</span>
                {b.status === "Confirmed" && (
                  <button onClick={() => onCancel(b)}
                    className="flex items-center gap-1 rounded-full border border-red-200 px-3 py-1 text-xs font-bold text-red-600 hover:bg-red-50">
                    <XCircle className="h-3.5 w-3.5" /> Cancel
                  </button>
                )}
              </div>
              <div className="divide-y divide-charcoal/[0.06]">
                {(b.booking_items || []).map((it) => {
                  const p = pmap[it.property_id] || {};
                  return (
                    <div key={it.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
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
                          {p.bedrooms ? ` · ${p.bedrooms} bed` : ""}
                          {p.bathrooms ? ` · ${p.bathrooms} bath` : ""}
                          {it.group_name ? ` · ${it.group_name}` : ""}
                        </p>
                        <p className="text-xs font-semibold text-charcoal/60">
                          {it.check_in} → {it.check_out} · {it.units} unit{it.units > 1 ? "s" : ""}
                          {it.guests ? ` · ${it.guests} guests` : ""}
                        </p>
                      </div>
                      <span className="font-bold text-charcoal">{chf(it.line_total_minor)}</span>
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
      )}
    </div>
  );
}
