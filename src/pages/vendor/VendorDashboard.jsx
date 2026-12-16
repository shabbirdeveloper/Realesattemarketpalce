import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Building2, CheckCircle2, Flame, Handshake, BadgeCheck, CalendarDays } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { useProperties } from "../../hooks/useProperties.js";
import { supabase } from "../../lib/supabase.js";
import PropertyBrowser from "../PropertyBrowser.jsx";

/**
 * Vendor dashboard — read-only. The database only returns this vendor's
 * own properties (vendor code prefix), so everything here is theirs alone.
 */
export default function VendorDashboard() {
  const { user, role, vendor, loading } = useAuth();
  const { properties } = useProperties();
  const [bookings, setBookings] = useState(null);

  useEffect(() => {
    if (role !== "vendor") return;
    supabase.rpc("vendor_bookings").then(({ data }) => setBookings(data || []));
  }, [role]);

  const counts = useMemo(() => {
    const c = { total: properties.length, available: 0, high_demand: 0, offered: 0, booked: 0 };
    properties.forEach((p) => { c[p.stage || "available"] = (c[p.stage || "available"] || 0) + 1; });
    return c;
  }, [properties]);

  if (loading) return <div className="p-10 text-center text-charcoal/50">Loading…</div>;
  if (!user) return <Navigate to="/vendor/login" replace />;
  if (role !== "vendor") return <Navigate to="/" replace />;

  const stats = [
    ["Properties", counts.total, Building2, "bg-charcoal text-white"],
    ["Available", counts.available, CheckCircle2, "bg-white text-emerald-700"],
    ["High Demand", counts.high_demand, Flame, "bg-gold text-white"],
    ["Offered", counts.offered, Handshake, "bg-charcoal text-white"],
    ["Booked", counts.booked, BadgeCheck, "bg-emerald-600 text-white"],
    ["Reserved", counts.reserved || 0, Handshake, "bg-[#57524a] text-white"],
    ["Sold out", counts.sold || 0, BadgeCheck, "bg-charcoal text-white"],
  ];

  return (
    <>
      <section className="mx-auto w-full max-w-[1288px] px-5 pt-6 md:px-6 md:pt-10">
        <p className="eyebrow">Vendor Portal</p>
        <h1 className="mt-2 text-[clamp(30px,4vw,48px)] font-extrabold tracking-[-0.03em]">
          {vendor?.name || "Your properties"}
          {vendor?.prefix && (
            <span className="ml-3 rounded-lg bg-charcoal px-2.5 py-1 align-middle text-base font-bold text-white">{vendor.prefix}</span>
          )}
        </h1>
        <p className="mt-2 text-charcoal/60">Only your own properties are shown here, with their live status.</p>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {stats.map(([t, n, Icon, cls]) => (
            <div key={t} className="rounded-[20px] border border-[#e0dbd0] bg-[#fcfbf7] p-4">
              <span className={`inline-grid h-9 w-9 place-items-center rounded-full ${cls}`}><Icon className="h-4 w-4" /></span>
              <b className="mt-2 block text-3xl font-extrabold">{n}</b>
              <span className="text-sm text-charcoal/60">{t}</span>
            </div>
          ))}
        </div>

        {/* Bookings on this vendor's properties (no client details) */}
        <div className="mt-8 rounded-[20px] border border-[#e0dbd0] bg-[#fcfbf7]">
          <h2 className="flex items-center gap-2 border-b border-[#e0dbd0] px-5 py-4 text-lg font-bold">
            <CalendarDays className="h-5 w-5 text-gold" /> Bookings
          </h2>
          {bookings === null ? (
            <p className="px-5 py-4 text-sm text-charcoal/50">Loading…</p>
          ) : bookings.length === 0 ? (
            <p className="px-5 py-4 text-sm text-charcoal/50">No bookings on your properties yet.</p>
          ) : (
            <div className="divide-y divide-[#e0dbd0]">
              {bookings.map((b, i) => {
                const p = properties.find((x) => x.id === b.property_id);
                return (
                  <div key={i} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                    {p ? (
                      <Link to={`/property/${p.slug}`} className="font-semibold hover:text-gold">{b.property_title}</Link>
                    ) : (
                      <span className="font-semibold">{b.property_title}</span>
                    )}
                    {p?.vendorCode && <span className="rounded bg-charcoal px-1.5 text-[10px] font-bold text-white">{p.vendorCode}</span>}
                    <span className="text-charcoal/55">{b.check_in} → {b.check_out} · {b.units} unit{b.units > 1 ? "s" : ""}</span>
                    <span className="flex-1" />
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      b.status === "Cancelled" ? "bg-red-50 text-red-600"
                      : b.payment_status === "paid" ? "bg-emerald-50 text-emerald-700" : "bg-gold/10 text-gold"}`}>
                      {b.status === "Cancelled" ? "Cancelled" : b.payment_status === "paid" ? "Paid" : "Awaiting payment"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Same search + filters + cards as the main site — only this vendor's properties */}
      <PropertyBrowser withHero={false} title="My Properties" />
    </>
  );
}
