import { useEffect, useState } from "react";
import { Tag, Check, XCircle } from "lucide-react";
import { listPriceRequests, respondPriceRequest, setRequestStatus, chf } from "../../services/booking.js";
import { supabase } from "../../lib/supabase.js";

export default function AdminPriceRequests() {
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState({});   // requestId -> {price, basis, fees, valid}

  const load = () => listPriceRequests().then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const send = async (r) => {
    const f = form[r.id] || {};
    const price = Math.round(parseFloat(f.price || "0") * 100);
    if (!price || price <= 0) return alert("Enter a valid price in CHF.");
    try {
      await respondPriceRequest(r.id, {
        price_minor: price,
        basis: f.basis || "night",
        fees_minor: Math.round(parseFloat(f.fees || "0") * 100) || 0,
        notes: f.notes || null,
        valid_until: f.valid ? new Date(f.valid).toISOString() : null,
      });
      // notify the requesting agent in-app
      try {
        const { data: ag } = await supabase.from("agents").select("user_id").eq("id", r.agent_id).single();
        if (ag?.user_id) {
          await supabase.rpc("notify", {
            p_recipient: ag.user_id, p_audience: null,
            p_title: "Price offered: " + (r.properties?.title || ""),
            p_body: "CHF " + (price / 100).toLocaleString() + " / " + (f.basis || "night"),
            p_link: "/agent/price-requests",
          });
        }
      } catch { /* best effort */ }
      load();
    } catch (e) { alert(e.message); }
  };

  const reject = async (r) => {
    if (!window.confirm("Reject this price request?")) return;
    await setRequestStatus(r.id, "Rejected"); load();
  };

  if (!rows) return <div className="p-8 text-charcoal/50">Loading…</div>;

  const pending = rows.filter((r) => ["Pending", "Under Review"].includes(r.status));
  const done = rows.filter((r) => !["Pending", "Under Review"].includes(r.status));

  const Card = ({ r, open }) => {
    const f = form[r.id] || {};
    const set = (k) => (e) => setForm((m) => ({ ...m, [r.id]: { ...m[r.id], [k]: e.target.value } }));
    const offer = (r.price_offers || [])[0];
    return (
      <div className="card-luxe p-5">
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
          Agent: <b>{r.agents?.name}</b> · {r.check_in} → {r.check_out} · {r.units} unit{r.units > 1 ? "s" : ""}
          {r.guests ? ` · ${r.guests} guests` : ""}
        </p>
        {r.message && <p className="mt-1 text-sm italic text-charcoal/50">“{r.message}”</p>}
        {offer && (
          <p className="mt-2 text-sm font-semibold text-charcoal">
            Offered: {chf(offer.price_minor)} / {offer.basis}
            {offer.fees_minor ? ` + ${chf(offer.fees_minor)} fees` : ""}
          </p>
        )}
        {open && (
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-charcoal/[0.06] pt-4 sm:grid-cols-5">
            <input className="field-luxe" placeholder="Price (CHF)" type="number" min="0" step="0.01"
              value={f.price || ""} onChange={set("price")} />
            <select className="field-luxe" value={f.basis || "night"} onChange={set("basis")}>
              <option value="night">per night / unit</option>
              <option value="stay">per stay / unit</option>
            </select>
            <input className="field-luxe" placeholder="Fees (CHF)" type="number" min="0" step="0.01"
              value={f.fees || ""} onChange={set("fees")} />
            <input className="field-luxe" type="date" title="Valid until"
              value={f.valid || ""} onChange={set("valid")} />
            <div className="flex gap-2">
              <button onClick={() => send(r)} className="btn-gold flex-1 px-3 py-2 text-xs">
                <Check className="h-3.5 w-3.5" /> Send Offer
              </button>
              <button onClick={() => reject(r)} className="text-red-500 hover:text-red-600">
                <XCircle className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="p-6 lg:p-8">
      <h1 className="mb-6 font-serif text-2xl font-bold text-charcoal">Price Requests</h1>
      <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-charcoal/50">Pending ({pending.length})</h2>
      <div className="space-y-4">
        {pending.length === 0 && <div className="card-luxe p-6 text-center text-charcoal/50">No pending requests.</div>}
        {pending.map((r) => <Card key={r.id} r={r} open />)}
      </div>
      {done.length > 0 && (
        <>
          <h2 className="mb-3 mt-8 text-sm font-bold uppercase tracking-wide text-charcoal/50">History</h2>
          <div className="space-y-4">{done.map((r) => <Card key={r.id} r={r} />)}</div>
        </>
      )}
    </div>
  );
}
