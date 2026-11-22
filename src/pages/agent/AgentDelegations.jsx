import { EVENT_DATES } from "../../config/event.js";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Users, Calendar, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { listDelegations, createDelegation } from "../../services/booking.js";

const empty = {
  name: "", client_name: "", client_contact: "", country: "",
  event_name: "", arrival: EVENT_DATES.from, departure: EVENT_DATES.to, total_guests: "",
  rooms_required: "", requirements: "",
};

export default function AgentDelegations() {
  const { agent, loading: authLoading } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!agent?.id) return;
    try {
      setRows(await listDelegations(agent.id));
    } catch (e) {
      toast?.error?.(e.message) ?? console.error(e);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [agent?.id]);

  if (!authLoading && !agent)
    return (
      <div className="p-8">
        <div className="card-luxe p-10 text-center text-charcoal/60">
          Your agent profile was not found or is not approved yet. Please ask the
          admin to approve your account in the Agents tab, then log in again.
        </div>
      </div>
    );

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      await createDelegation({
        agent_id: agent.id,
        name: form.name.trim(),
        client_name: form.client_name || null,
        client_contact: form.client_contact || null,
        country: form.country || null,
        event_name: form.event_name || null,
        arrival: form.arrival || null,
        departure: form.departure || null,
        total_guests: form.total_guests ? Number(form.total_guests) : null,
        rooms_required: form.rooms_required ? Number(form.rooms_required) : null,
        requirements: form.requirements || null,
      });
      setOpen(false); setForm(empty); load();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-charcoal">My Delegations</h1>
          <p className="text-sm text-charcoal/55">Group bookings for your clients and events.</p>
        </div>
        <button onClick={() => setOpen(true)} className="btn-gold">
          <Plus className="h-4 w-4" /> New Delegation
        </button>
      </div>

      {loading ? (
        <p className="text-charcoal/50">Loading…</p>
      ) : rows.length === 0 ? (
        <div className="card-luxe p-10 text-center text-charcoal/55">
          No delegations yet. Create your first one to start selecting properties.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((d) => {
            const selected = (d.delegation_items || []).filter((i) => i.status === "selected").length;
            const booked = (d.delegation_items || []).filter((i) => i.status === "booked").length;
            return (
              <Link key={d.id} to={`/agent/delegations/${d.id}`}
                className="card-luxe group p-5 transition hover:-translate-y-0.5 hover:shadow-card">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-serif text-lg font-bold text-charcoal group-hover:text-gold">{d.name}</h3>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    d.status === "Active" ? "bg-gold/10 text-gold" : "bg-charcoal/10 text-charcoal/60"}`}>
                    {d.status}
                  </span>
                </div>
                {d.client_name && <p className="mt-1 text-sm text-charcoal/60">{d.client_name}</p>}
                <div className="mt-4 flex flex-wrap gap-4 text-sm text-charcoal/60">
                  {d.arrival && (
                    <span className="flex items-center gap-1.5">
                      <Calendar className="h-4 w-4 text-gold" />
                      {d.arrival} → {d.departure || "?"}
                    </span>
                  )}
                  {d.total_guests && (
                    <span className="flex items-center gap-1.5">
                      <Users className="h-4 w-4 text-gold" /> {d.total_guests} guests
                    </span>
                  )}
                </div>
                <div className="mt-4 flex gap-2 text-xs font-semibold">
                  <span className="rounded-full bg-cloud px-3 py-1 text-charcoal/70">{selected} selected</span>
                  <span className="rounded-full bg-charcoal px-3 py-1 text-white">{booked} booked</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <form onSubmit={save} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-lift">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-serif text-xl font-bold text-charcoal">New Delegation</h2>
              <button type="button" onClick={() => setOpen(false)}><X className="h-5 w-5 text-charcoal/50" /></button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input className="field-luxe sm:col-span-2" placeholder="Delegation name *" value={form.name} onChange={set("name")} required />
              <input className="field-luxe" placeholder="Client / organization" value={form.client_name} onChange={set("client_name")} />
              <input className="field-luxe" placeholder="Client contact (email/phone)" value={form.client_contact} onChange={set("client_contact")} />
              <input className="field-luxe" placeholder="Country" value={form.country} onChange={set("country")} />
              <input className="field-luxe" placeholder="Event name" value={form.event_name} onChange={set("event_name")} />
              <label className="text-xs font-semibold text-charcoal/50">Arrival
                <input type="date" className="field-luxe mt-1" value={form.arrival} onChange={set("arrival")} />
              </label>
              <label className="text-xs font-semibold text-charcoal/50">Departure
                <input type="date" className="field-luxe mt-1" value={form.departure} onChange={set("departure")} />
              </label>
              <input type="number" min="1" className="field-luxe" placeholder="Total guests" value={form.total_guests} onChange={set("total_guests")} />
              <input type="number" min="1" className="field-luxe" placeholder="Rooms required" value={form.rooms_required} onChange={set("rooms_required")} />
              <textarea className="field-luxe sm:col-span-2" rows="2" placeholder="Special requirements" value={form.requirements} onChange={set("requirements")} />
            </div>
            <button disabled={saving} className="btn-gold mt-5 w-full py-3">
              {saving ? "Saving…" : "Create Delegation"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
