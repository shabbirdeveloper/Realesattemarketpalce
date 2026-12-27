import { useEffect, useState } from "react";
import { Inbox, Check, X, Users, Calendar, Mail } from "lucide-react";
import { supabase } from "../../lib/supabase.js";
import Review from "../../components/ai/Review.jsx";
import { reviewsOf } from "../../services/ai.js";
import SentOffers from "../../components/v35/SentOffers.jsx";
import { decideProposal } from "../../services/booking.js";

/** Admin — agent proposals awaiting approval. Approve → agent can generate the quotation. */
export default function AdminProposals() {
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState("");
  const [checks, setChecks] = useState({}); // automatic check per proposal (fix33)

  const load = async () => {
    const { data, error } = await supabase
      .from("delegations")
      .select(`id,name,client_name,client_contact,country,arrival,departure,total_guests,
        proposal_status,proposal_sent_at,proposal_decided_at,proposal_note,
        agents(name,email),
        delegation_items(id,status,units,guests,check_in,check_out,
          properties(title,location), inventory_groups(name))`)
      .neq("proposal_status", "none")
      .order("proposal_sent_at", { ascending: false });
    setRows(error ? [] : data || []);
    const open = (data || []).filter((d) => d.proposal_status === "pending").map((d) => d.id);
    if (open.length) reviewsOf("proposal", open).then((r) => setChecks(Object.fromEntries(r.map((x) => [x.entity_id, x])))).catch(() => {});
  };
  useEffect(() => { load(); }, []);

  const decide = async (d, approve) => {
    let note = null;
    if (!approve) note = prompt("Reason for rejection (optional):") || null;
    else if (!confirm(`Approve proposal "${d.name}"? The agent will be able to generate the quotation.`)) return;
    setBusy(d.id);
    try { await decideProposal(d.id, approve, note); await load(); }
    catch (e) { alert(e.message); }
    setBusy("");
  };

  if (!rows) return <div className="p-8 text-charcoal/50">Loading…</div>;

  const pending = rows.filter((d) => d.proposal_status === "pending");
  const decided = rows.filter((d) => d.proposal_status !== "pending");

  const Card = ({ d, showActions }) => {
    const items = (d.delegation_items || []).filter((i) => i.status === "selected" || i.status === "booked");
    return (
      <div className="card-luxe overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-charcoal/[0.06] px-5 py-4">
          <div>
            <p className="font-serif text-lg font-bold text-charcoal">{d.name}</p>
            <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-charcoal/60">
              <span className="flex items-center gap-1"><Mail className="h-3.5 w-3.5 text-gold" />{d.agents?.name}{d.agents?.email ? ` · ${d.agents.email}` : ""}</span>
              {d.client_name && <span>Client: {d.client_name}</span>}
              {d.arrival && <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5 text-gold" />{d.arrival} → {d.departure}</span>}
              {d.total_guests && <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5 text-gold" />{d.total_guests} guests</span>}
            </p>
          </div>
          {showActions ? (
            <div className="flex gap-2">
              <button disabled={busy === d.id} onClick={() => decide(d, true)}
                className="btn bg-charcoal py-2 text-white hover:bg-gold">
                <Check className="h-4 w-4" /> Approve
              </button>
              <button disabled={busy === d.id} onClick={() => decide(d, false)}
                className="btn border border-red-200 bg-red-50 py-2 text-red-600 hover:bg-red-500 hover:text-white">
                <X className="h-4 w-4" /> Reject
              </button>
            </div>
          ) : (
            <span className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase ${
              d.proposal_status === "approved" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>
              {d.proposal_status}
            </span>
          )}
        </div>
        {showActions && checks[d.id] && <div className="border-b border-charcoal/[0.06] bg-[#fcfbf7] px-5 py-4"><h3 className="mb-1.5 text-sm font-bold">Automatic check</h3><Review r={checks[d.id]} /></div>}
        <div className="divide-y divide-charcoal/[0.05]">
          {items.map((it) => (
            <div key={it.id} className="flex flex-wrap items-center gap-2 px-5 py-2.5 text-sm">
              <span className="font-semibold text-charcoal">{it.properties?.title}</span>
              {it.inventory_groups?.name && <span className="text-charcoal/50">— {it.inventory_groups.name}</span>}
              <span className="flex-1" />
              <span className="text-xs text-charcoal/55">
                {it.properties?.location} · {it.check_in} → {it.check_out} · {it.units} unit{it.units > 1 ? "s" : ""}
              </span>
            </div>
          ))}
        </div>
        {d.proposal_note && (
          <p className="border-t border-charcoal/[0.06] px-5 py-2.5 text-xs text-charcoal/55">
            Note: {d.proposal_note}
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="font-serif text-2xl font-bold text-charcoal">Proposals</h1>
        <p className="text-sm text-charcoal/55">
          Agents send delegation proposals here. Approve to let the agent generate the quotation.
        </p>
      </div>
      <SentOffers />
      <h2 className="mb-4 font-heading text-[21px] font-bold tracking-[-.025em] text-charcoal md:text-2xl">Proposals from agents</h2>

      {pending.length === 0 ? (
        <div className="card-luxe mb-8 flex items-center gap-3 p-8 text-charcoal/50">
          <Inbox className="h-5 w-5 text-gold" /> No proposals awaiting approval.
        </div>
      ) : (
        <div className="mb-8 space-y-4">
          {pending.map((d) => <Card key={d.id} d={d} showActions />)}
        </div>
      )}

      {decided.length > 0 && (
        <>
          <h2 className="mb-3 font-serif text-lg font-bold text-charcoal">Recently decided</h2>
          <div className="space-y-4">
            {decided.slice(0, 10).map((d) => <Card key={d.id} d={d} />)}
          </div>
        </>
      )}
    </div>
  );
}
