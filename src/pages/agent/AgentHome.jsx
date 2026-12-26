import DelegationIcon from "../../components/DelegationIcon.jsx";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarCheck, FileText, Tag, Building2, Plus,
  ArrowRight, Clock, TrendingUp, Search,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { chf } from "../../services/booking.js";
import { supabase } from "../../lib/supabase.js";

/** Only the columns the dashboard shows — 4 small queries in parallel. */
async function loadAgentDashboard(agentId) {
  const rows = (p) => p.then((r) => r.data || []).catch(() => []);
  const [dels, bookings, quotes, prs] = await Promise.all([
    rows(supabase.from("delegations")
      .select("id,name,status,arrival,departure,created_at,delegation_items(status)")
      .eq("agent_id", agentId).order("created_at", { ascending: false }).limit(200)),
    rows(supabase.from("bookings")
      .select("id,reference,status,total_minor,created_at,booking_items(id,property_title,group_name,check_in)")
      .eq("agent_id", agentId).order("created_at", { ascending: false }).limit(200)),
    rows(supabase.from("quotations")
      .select("id,number,version,total_minor,created_at")
      .eq("agent_id", agentId).order("created_at", { ascending: false }).limit(200)),
    rows(supabase.from("price_requests")
      .select("id,status")
      .eq("agent_id", agentId).limit(500)),
  ]);
  return { dels, bookings, quotes, prs };
}

/** Agent Dashboard — complete management overview. */
export default function AgentHome() {
  const { agent, profile, loading: authLoading } = useAuth();
  const cacheKey = agent?.id ? `rb_dash_v1_${agent.id}` : null;
  const [d, setD] = useState(() => {
    try { return cacheKey ? JSON.parse(localStorage.getItem(cacheKey) || "null") : null; } catch { return null; }
  });

  useEffect(() => {
    if (!agent?.id) return;
    // show the last copy instantly, then refresh quietly in the background
    try { const c = JSON.parse(localStorage.getItem(cacheKey) || "null"); if (c) setD(c); } catch { /* ignore */ }
    let active = true;
    loadAgentDashboard(agent.id).then((fresh) => {
      if (!active) return;
      setD(fresh);
      try { localStorage.setItem(cacheKey, JSON.stringify(fresh)); } catch { /* full */ }
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent?.id]);

  if (!authLoading && !agent)
    return <div className="p-8"><div className="card-luxe p-10 text-center text-charcoal/60">
      Agent profile not found — please ask the admin to approve your account.</div></div>;
  if (!d) return <div className="p-8 text-charcoal/50">Loading dashboard…</div>;

  const { dels, bookings, quotes, prs } = d;
  const today = new Date().toISOString().slice(0, 10);

  const activeDels = dels.filter((x) => x.status === "Active");
  const selectedCount = dels.reduce(
    (s, x) => s + (x.delegation_items || []).filter((i) => i.status === "selected").length, 0);
  const confirmed = bookings.filter((b) => b.status === "Confirmed");
  const pendingPr = prs.filter((r) => ["Pending", "Under Review", "Price Offered"].includes(r.status));
  const quoteValue = quotes.reduce((s, q) => s + (q.total_minor || 0), 0);
  const upcoming = confirmed
    .flatMap((b) => (b.booking_items || []).map((i) => ({ ...i, ref: b.reference })))
    .filter((i) => i.check_in >= today)
    .sort((a, b) => (a.check_in < b.check_in ? -1 : 1))
    .slice(0, 5);

  const stats = [
    { icon: DelegationIcon, label: "Active Delegations", value: activeDels.length, to: "/agent/delegations" },
    { icon: Building2, label: "Selected Properties", value: selectedCount, to: "/agent/delegations" },
    { icon: CalendarCheck, label: "Confirmed Bookings", value: confirmed.length, to: "/agent/bookings" },
    { icon: Tag, label: "Pending Price Requests", value: pendingPr.length, to: "/agent/price-requests" },
    { icon: FileText, label: "Quotations Issued", value: quotes.length, to: "/agent/quotations" },
    { icon: TrendingUp, label: "Total Quotation Value", value: chf(quoteValue), to: "/agent/quotations" },
  ];

  const activity = [
    ...bookings.map((b) => ({
      at: b.created_at, text: `Booking ${b.reference} confirmed — ${chf(b.total_minor)}`, to: "/agent/bookings",
    })),
    ...quotes.map((q) => ({
      at: q.created_at, text: `Quotation ${q.number} v${q.version} issued`, to: "/agent/quotations",
    })),
    ...dels.map((x) => ({
      at: x.created_at, text: `Delegation "${x.name}" created`, to: `/agent/delegations/${x.id}`,
    })),
  ].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 8);

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-charcoal">
            Welcome{profile?.fullName ? `, ${profile.fullName}` : agent?.name ? `, ${agent.name}` : ""}
          </h1>
          <p className="text-sm text-charcoal/55">Your delegation & booking management overview.</p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <Link to="/listings" className="btn-outline flex-1 justify-center sm:flex-none"><Search className="h-4 w-4" /> Browse Properties</Link>
          <Link to="/agent/delegations" className="btn-gold flex-1 justify-center sm:flex-none"><Plus className="h-4 w-4" /> New Delegation</Link>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {stats.map(({ icon: Icon, label, value, to }) => (
          <Link key={label} to={to}
            className="card-luxe group p-4 transition hover:-translate-y-0.5 hover:shadow-card">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold/10 text-gold transition group-hover:bg-gold group-hover:text-white">
              <Icon className="h-5 w-5" />
            </span>
            <p className="mt-3 font-serif text-xl font-bold text-charcoal">{value}</p>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-charcoal/45">{label}</p>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Upcoming arrivals */}
        <div className="card-luxe overflow-hidden">
          <div className="flex items-center justify-between border-b border-charcoal/[0.06] px-5 py-4">
            <h2 className="font-serif text-lg font-bold text-charcoal">Upcoming Arrivals</h2>
            <Link to="/agent/bookings" className="flex items-center gap-1 text-xs font-bold text-gold">
              All bookings <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <p className="p-8 text-center text-sm text-charcoal/45">No upcoming check-ins.</p>
          ) : (
            <div className="divide-y divide-charcoal/[0.04]">
              {upcoming.map((i) => (
                <div key={i.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <CalendarCheck className="h-4 w-4 shrink-0 text-gold" />
                  <span className="min-w-0 flex-1 truncate font-semibold text-charcoal">
                    {i.property_title}{i.group_name ? ` — ${i.group_name}` : ""}
                  </span>
                  <span className="text-charcoal/50">{i.check_in}</span>
                  <span className="rounded bg-cloud px-2 py-0.5 text-[10px] font-bold text-charcoal/60">{i.ref}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent activity */}
        <div className="card-luxe overflow-hidden">
          <div className="border-b border-charcoal/[0.06] px-5 py-4">
            <h2 className="font-serif text-lg font-bold text-charcoal">Recent Activity</h2>
          </div>
          {activity.length === 0 ? (
            <div className="p-8 text-center text-sm text-charcoal/45">
              <p>No activity yet.</p>
              <Link to="/agent/delegations" className="btn-gold mt-4 inline-flex">
                <Plus className="h-4 w-4" /> Create your first delegation
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-charcoal/[0.04]">
              {activity.map((a, i) => (
                <Link key={i} to={a.to} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-cloud">
                  <Clock className="h-4 w-4 shrink-0 text-gold" />
                  <span className="min-w-0 flex-1 truncate text-charcoal">{a.text}</span>
                  <span className="shrink-0 text-[11px] text-charcoal/40">
                    {new Date(a.at).toLocaleDateString("en-GB")}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Delegations snapshot */}
      {activeDels.length > 0 && (
        <div className="card-luxe mt-6 overflow-hidden">
          <div className="flex items-center justify-between border-b border-charcoal/[0.06] px-5 py-4">
            <h2 className="font-serif text-lg font-bold text-charcoal">Active Delegations</h2>
            <Link to="/agent/delegations" className="flex items-center gap-1 text-xs font-bold text-gold">
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-charcoal/[0.04]">
            {activeDels.slice(0, 5).map((x) => {
              const sel = (x.delegation_items || []).filter((i) => i.status === "selected").length;
              const booked = (x.delegation_items || []).filter((i) => i.status === "booked").length;
              return (
                <Link key={x.id} to={`/agent/delegations/${x.id}`}
                  className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm hover:bg-cloud">
                  <DelegationIcon className="h-4 w-4 text-gold" />
                  <span className="min-w-[140px] flex-1 font-semibold text-charcoal">{x.name}</span>
                  {x.arrival && <span className="text-charcoal/50">{x.arrival} → {x.departure}</span>}
                  <span className="rounded-full bg-cloud px-2.5 py-0.5 text-[11px] font-bold text-charcoal/60">{sel} selected</span>
                  <span className="rounded-full bg-charcoal px-2.5 py-0.5 text-[11px] font-bold text-white">{booked} booked</span>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
