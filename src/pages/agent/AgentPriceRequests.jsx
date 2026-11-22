import { useEffect, useState } from "react";
import { Tag, Check } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { listPriceRequests, setRequestStatus, chf } from "../../services/booking.js";

export default function AgentPriceRequests() {
  const { agent, loading: authLoading } = useAuth();
  const [rows, setRows] = useState(null);

  const load = () =>
    agent?.id && listPriceRequests({ agentId: agent.id }).then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [agent?.id]);

  const accept = async (r) => {
    await setRequestStatus(r.id, "Accepted");
    load();
  };

  if (!authLoading && !agent)
    return <div className="p-8"><div className="card-luxe p-10 text-center text-charcoal/60">
      Agent profile not found — please ask the admin to approve your account.</div></div>;
  if (!rows) return <div className="p-8 text-charcoal/50">Loading…</div>;

  return (
    <div className="p-6 lg:p-8">
      <h1 className="mb-6 font-serif text-2xl font-bold text-charcoal">Price Requests</h1>
      {rows.length === 0 ? (
        <div className="card-luxe p-10 text-center text-charcoal/55">
          No price requests yet — request prices from a delegation basket.
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((r) => {
            const offer = (r.price_offers || [])[0];
            return (
              <div key={r.id} className="card-luxe p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Tag className="h-4 w-4 text-gold" />
                  <span className="font-bold text-charcoal">{r.properties?.title}</span>
                  {r.inventory_groups?.name && <span className="text-sm text-charcoal/50">· {r.inventory_groups.name}</span>}
                  <span className="flex-1" />
                  <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                    r.status === "Pending" ? "bg-amber-50 text-amber-600"
                    : r.status === "Price Offered" ? "bg-gold/10 text-gold"
                    : r.status === "Accepted" ? "bg-emerald-50 text-emerald-700"
                    : "bg-charcoal/10 text-charcoal/50"}`}>{r.status}</span>
                </div>
                <p className="mt-1 text-sm text-charcoal/60">
                  {r.check_in} → {r.check_out} · {r.units} unit{r.units > 1 ? "s" : ""}{r.guests ? ` · ${r.guests} guests` : ""}
                </p>
                {offer && (
                  <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-cloud p-3">
                    <p className="text-sm">
                      <b>{chf(offer.price_minor)}</b> / {offer.basis}
                      {offer.fees_minor ? ` + ${chf(offer.fees_minor)} fees` : ""}
                      {offer.valid_until ? ` · valid until ${new Date(offer.valid_until).toLocaleDateString("en-GB")}` : ""}
                    </p>
                    {offer.notes && <p className="text-xs italic text-charcoal/50">{offer.notes}</p>}
                    <span className="flex-1" />
                    {r.status === "Price Offered" && (
                      <button onClick={() => accept(r)} className="btn-gold px-4 py-2 text-xs">
                        <Check className="h-3.5 w-3.5" /> Accept Offer
                      </button>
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
