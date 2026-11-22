import { useEffect, useState } from "react";
import { BarChart3, TrendingUp, CalendarCheck, Percent, XCircle, Building2 } from "lucide-react";
import { occupancyReport, chf } from "../../services/booking.js";

const iso = (d) => d.toISOString().slice(0, 10);
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export default function AdminReport() {
  const today = new Date();
  const [ym, setYm] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    setData(null); setErr("");
    const from = iso(new Date(Date.UTC(ym.y, ym.m, 1)));
    const to = iso(new Date(Date.UTC(ym.y, ym.m + 1, 1)));
    occupancyReport(from, to).then(setData).catch((e) => setErr(e.message || String(e)));
  }, [ym]);

  const prev = () => setYm(({ y, m }) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }));
  const next = () => setYm(({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }));

  const b = data?.bookings || {};
  const maxRev = Math.max(1, ...(data?.top_properties || []).map((t) => t.revenue_minor || 0));

  const Card = ({ icon: Icon, label, value, sub }) => (
    <div className="card-luxe p-5">
      <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-charcoal/50">
        <Icon className="h-4 w-4 text-gold" /> {label}
      </p>
      <p className="mt-2 font-serif text-3xl font-bold text-charcoal">{value}</p>
      {sub && <p className="mt-1 text-xs text-charcoal/50">{sub}</p>}
    </div>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 font-serif text-2xl font-bold text-charcoal">
          <BarChart3 className="h-6 w-6 text-gold" /> Occupancy & Revenue
        </h1>
        <div className="flex items-center gap-3">
          <button className="btn-outline px-3 py-1.5" onClick={prev}>‹</button>
          <span className="min-w-[160px] text-center font-serif text-lg font-bold text-charcoal">
            {MONTHS[ym.m]} {ym.y}
          </span>
          <button className="btn-outline px-3 py-1.5" onClick={next}>›</button>
        </div>
      </div>

      {err && <p className="mt-6 text-sm font-semibold text-red-600">Error: {err}</p>}
      {!data && !err && <p className="mt-8 text-center text-charcoal/50">Loading report…</p>}

      {data && (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card icon={CalendarCheck} label="Bookings"
              value={b.count ?? 0}
              sub={b.cancelled ? `${b.cancelled} cancelled` : "this month"} />
            <Card icon={TrendingUp} label="Revenue"
              value={chf(b.revenue_minor || 0)}
              sub="confirmed bookings" />
            <Card icon={Percent} label="Occupancy"
              value={`${data.occupancy_pct ?? 0}%`}
              sub={`${data.booked_nights} booked nights / ${data.total_units} units × ${data.days} days`} />
            <Card icon={XCircle} label="Blocked nights"
              value={data.blocked_nights ?? 0}
              sub={`${data.arrivals ?? 0} arrivals this month`} />
          </div>

          {/* Top properties */}
          <div className="card-luxe mt-6 p-6">
            <h2 className="flex items-center gap-2 font-serif text-lg font-bold text-charcoal">
              <Building2 className="h-5 w-5 text-gold" /> Top properties by revenue
            </h2>
            {(data.top_properties || []).length === 0 ? (
              <p className="mt-3 text-sm text-charcoal/50">Is mahine koi confirmed booking nahi.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {data.top_properties.map((t, i) => (
                  <div key={i}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="font-semibold text-charcoal">{i + 1}. {t.title}</span>
                      <span className="whitespace-nowrap font-bold text-charcoal">
                        {chf(t.revenue_minor || 0)}
                        <span className="ml-2 font-normal text-charcoal/45">
                          {t.bookings} booking{t.bookings > 1 ? "s" : ""} · {t.nights} nights
                        </span>
                      </span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-cloud">
                      <div className="h-2 rounded-full bg-gold"
                        style={{ width: `${Math.max(4, (100 * (t.revenue_minor || 0)) / maxRev)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top agents */}
          <div className="card-luxe mt-6 p-6">
            <h2 className="font-serif text-lg font-bold text-charcoal">Top agents</h2>
            {(data.top_agents || []).length === 0 ? (
              <p className="mt-3 text-sm text-charcoal/50">Koi data nahi.</p>
            ) : (
              <table className="mt-4 w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] font-bold uppercase tracking-wide text-charcoal/50">
                    <th className="pb-2">Agent</th>
                    <th className="pb-2 text-center">Bookings</th>
                    <th className="pb-2 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {data.top_agents.map((a, i) => (
                    <tr key={i} className="border-t border-charcoal/10">
                      <td className="py-2.5 font-semibold text-charcoal">{a.name}</td>
                      <td className="py-2.5 text-center">{a.bookings}</td>
                      <td className="py-2.5 text-right font-bold text-charcoal">{chf(a.revenue_minor || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
