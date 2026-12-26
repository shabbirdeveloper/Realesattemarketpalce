import DelegationIcon from "../../components/DelegationIcon.jsx";
import { useEffect, useState } from "react";
import { ChevronDown, Link2Off, FileText } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase.js";
import { chf, revokeShareLink } from "../../services/booking.js";
import PropertyCard from "../../components/PropertyCard.jsx";
import { useProperties } from "../../hooks/useProperties.js";

/** 1 Selected → 2 Offered (proposal sent) → 3 Reserved (client accepted / booked) → 4 Booked (paid). */
function stageOf(d, it) {
  const live = (d.bookings || []).filter((b) => b.status !== "Cancelled");
  if (it.status === "booked") return live.some((b) => b.payment_status === "paid") ? 4 : 3;
  if ((d.quotations || []).some((q) => q.client_status === "accepted")) return 3;
  if (["pending", "approved"].includes(d.proposal_status) ||
      (d.quotations || []).some((q) => (q.share_links || []).length)) return 2;
  return 1;
}

/** Admin — all delegations across every agent, with drill-down. */
export default function AdminDelegations() {
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  const { properties } = useProperties();
  const byId = Object.fromEntries(properties.map((p) => [p.id, p]));

  const load = async () => {
    const { data, error } = await supabase
      .from("delegations")
      .select(`*, agents(name,email),
        delegation_items(*, properties(title,location), inventory_groups(name)),
        quotations(id,number,version,total_minor,provisional,created_at,client_status,
          share_links(id,expires_at,revoked_at)),
        bookings(id,status,payment_status)`)
      .order("created_at", { ascending: false });
    if (!error) setRows(data || []);
    else setRows([]);
  };
  useEffect(() => { load(); }, []);

  if (!rows) return <div className="p-8 text-charcoal/50">Loading…</div>;

  const filtered = rows.filter((d) =>
    `${d.name} ${d.client_name || ""} ${d.agents?.name || ""} ${d.status}`
      .toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-2xl font-bold text-charcoal">Delegations</h1>
        <input className="field-luxe w-full sm:w-72" placeholder="Search by name, agent, status…"
          value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {filtered.length === 0 ? (
        <div className="card-luxe p-10 text-center text-charcoal/55">No delegations found.</div>
      ) : (
        <div className="space-y-3">
          {filtered.map((d) => {
            const items = (d.delegation_items || []).filter((i) => i.status !== "removed");
            const expanded = open === d.id;
            return (
              <div key={d.id} className="card-luxe overflow-hidden">
                <button onClick={() => setOpen(expanded ? null : d.id)}
                  className="flex w-full flex-wrap items-center gap-3 px-5 py-4 text-left hover:bg-cloud">
                  <DelegationIcon className="h-5 w-5 text-gold" />
                  <div className="min-w-[180px] flex-1">
                    <p className="font-bold text-charcoal">{d.name}</p>
                    <p className="text-xs text-charcoal/50">
                      Agent: {d.agents?.name} · {d.client_name || "—"}
                      {d.arrival ? ` · ${d.arrival} → ${d.departure}` : ""}
                      {d.total_guests ? ` · ${d.total_guests} guests` : ""}
                    </p>
                  </div>
                  <span className="rounded-full bg-cloud px-3 py-1 text-xs font-bold text-charcoal/60">
                    {items.length} propert{items.length === 1 ? "y" : "ies"}
                  </span>
                  <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                    d.status === "Active" ? "bg-gold/10 text-gold" : "bg-charcoal/10 text-charcoal/50"}`}>
                    {d.status}
                  </span>
                  <ChevronDown className={`h-4 w-4 text-charcoal/40 transition-transform ${expanded ? "rotate-180" : ""}`} />
                </button>

                {expanded && (
                  <div className="border-t border-charcoal/[0.06]">
                    {/* Covering Letter · Proposal · Invoice for this delegation */}
                    <div className="flex flex-wrap items-center gap-3 border-b border-charcoal/[0.06] bg-cloud/50 px-5 py-3">
                      <Link to={`/delegation-docs/${d.id}`} className="btn bg-[#B64455] px-4 py-2 text-sm text-white hover:bg-[#8f2f3d]">
                        <FileText className="h-4 w-4" /> Documents
                      </Link>
                      <span className="text-xs text-charcoal/55">Covering Letter · Proposal · Invoice and Contract — fill the prices, then issue to the agent.</span>
                    </div>
                    {/* Same property cards as the Properties section */}
                    {items.length === 0 ? (
                      <p className="px-5 py-3 text-sm text-charcoal/45">Empty basket.</p>
                    ) : (
                      <div className="grid grid-cols-1 gap-x-6 gap-y-8 p-5 sm:grid-cols-2 xl:grid-cols-3">
                        {items.map((it) => {
                          const p = byId[it.property_id];
                          const meta = (
                            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                              {it.inventory_groups?.name && (
                                <span className="font-semibold text-charcoal">{it.inventory_groups.name}</span>
                              )}
                              <span className="text-charcoal/50">
                                {it.units} unit{it.units > 1 ? "s" : ""}
                              </span>

                            </div>
                          );
                          return p ? (
                            <div key={it.id} className="flex flex-col">
                              {meta}
                              <div className="flex-1"><PropertyCard property={p} stage={stageOf(d, it)} /></div>
                            </div>
                          ) : (
                            <div key={it.id} className="card-luxe flex flex-col justify-center p-5 text-sm">
                              {meta}
                              <p className="font-semibold text-charcoal">{it.properties?.title}</p>
                              <p className="text-charcoal/50">{it.check_in} → {it.check_out}</p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {(d.quotations || []).length > 0 && (
                      <div className="border-t border-charcoal/[0.06] bg-cloud px-5 py-3">
                        {(d.quotations || []).map((qt) => (
                          <div key={qt.id} className="flex flex-wrap items-center gap-3 py-1.5 text-sm">
                            <span className="font-semibold">{qt.number} <span className="text-charcoal/40">v{qt.version}</span></span>
                            {qt.provisional && <span className="rounded bg-amber-50 px-1.5 text-[10px] font-bold text-amber-600">PROVISIONAL</span>}
                            <span>{chf(qt.total_minor)}</span>
                            <span className="flex-1" />
                            {(qt.share_links || []).filter((l) => !l.revoked_at).map((l) => (
                              <button key={l.id}
                                onClick={() => revokeShareLink(l.id).then(load)}
                                className="flex items-center gap-1 text-[11px] font-bold text-red-500 hover:underline">
                                <Link2Off className="h-3 w-3" /> Revoke share link
                              </button>
                            ))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
