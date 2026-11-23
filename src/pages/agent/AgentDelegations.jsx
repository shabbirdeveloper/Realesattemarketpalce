import { EVENT_DATES } from "../../config/event.js";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Users, Calendar, X, Trash2, UserRound } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { listDelegations, createDelegation, deleteDelegation } from "../../services/booking.js";

const empty = {
  name: "", client_name: "", client_contact: "", country: "",
  event_name: "", arrival: EVENT_DATES.from, departure: EVENT_DATES.to, total_guests: "",
  rooms_required: "", max_guests_per_unit: "", preferred_location: "",
  accommodation_preference: "anywhere", requirements: "",
};

import { ACTIVE_LOCATIONS } from "../../config/locations.js";
import { COUNTRIES, flagUrl } from "../../config/countries.js";
export { ACTIVE_LOCATIONS };

const ACCOM_PREFS = [
  { value: "one_property", title: "All at One Property",
    desc: "Whole delegation in a single property (hotel rooms OK)." },
  { value: "clustered", title: "Close Vicinity / Clustered",
    desc: "Multiple nearby properties. A small surcharge applies." },
  { value: "anywhere", title: "Anywhere",
    desc: "Any suitable property in the selected locations." },
];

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

  const remove = async (e, d) => {
    e.preventDefault(); e.stopPropagation();
    const booked = (d.delegation_items || []).filter((i) => i.status === "booked").length;
    if (booked > 0) {
      alert("This delegation has booked properties. Cancel the booking first, then delete.");
      return;
    }
    if (!confirm(`Delete delegation "${d.name}"? This cannot be undone.`)) return;
    try {
      await deleteDelegation(d.id);
      setRows((rs) => rs.filter((r) => r.id !== d.id));
      toast?.success?.("Delegation deleted");
    } catch (err) { alert(err.message); }
  };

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
        max_guests_per_unit: form.max_guests_per_unit ? Number(form.max_guests_per_unit) : null,
        preferred_location: form.preferred_location || null,
        accommodation_preference: form.accommodation_preference || "anywhere",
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
        <button onClick={() => setOpen(true)} className="btn-gold w-full justify-center sm:w-auto">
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
                className="card-luxe group relative overflow-hidden p-5 transition hover:-translate-y-0.5 hover:shadow-card">
                <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-gold via-gold/40 to-transparent" />
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    {flagUrl(d.country) ? (
                      <img src={flagUrl(d.country)} alt={d.country}
                        className="h-11 w-11 shrink-0 rounded-full object-cover shadow-inner ring-1 ring-charcoal/10" />
                    ) : (
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cloud font-serif text-lg font-bold text-gold shadow-inner ring-1 ring-gold/20">
                        {(d.name || "D").trim()[0].toUpperCase()}
                      </span>
                    )}
                    <div>
                      <h3 className="font-serif text-lg font-bold capitalize leading-tight text-charcoal group-hover:text-gold">{d.name}</h3>
                      {d.country && <p className="text-xs font-semibold capitalize text-charcoal/50">{d.country}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      d.status === "Active" ? "bg-gold/10 text-gold" : "bg-charcoal/10 text-charcoal/60"}`}>
                      {d.status}
                    </span>
                    <button type="button" onClick={(e) => remove(e, d)} title="Delete delegation"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-charcoal/30 transition hover:bg-red-50 hover:text-red-500">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-4 divide-y divide-charcoal/[0.07] border-t border-charcoal/[0.07] text-sm">
                  {d.client_name && (
                    <div className="flex items-center justify-between gap-2 py-2.5">
                      <span className="flex items-center gap-2 font-medium text-charcoal/80">
                        <UserRound className="h-4 w-4 text-gold" /> {d.client_name}
                      </span>
                      <span className="text-[9px] font-bold uppercase tracking-[0.22em] text-charcoal/40">Client</span>
                    </div>
                  )}
                  {d.arrival && (
                    <div className="flex items-center gap-2 py-2.5 font-medium text-charcoal/80">
                      <Calendar className="h-4 w-4 text-gold" /> {d.arrival} → {d.departure || "?"}
                    </div>
                  )}
                  {d.total_guests && (
                    <div className="flex items-center gap-2 py-2.5 font-medium text-charcoal/80">
                      <Users className="h-4 w-4 text-gold" /> {d.total_guests} guests
                    </div>
                  )}
                </div>
                <div className="mt-3 flex gap-2 text-xs font-bold">
                  <span className="rounded-full bg-cloud px-3.5 py-1.5 text-charcoal/70">{selected} selected</span>
                  <span className="rounded-full bg-charcoal px-3.5 py-1.5 text-white">{booked} booked</span>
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
              <select className="field-luxe" value={form.country} onChange={set("country")}>
                <option value="">Country…</option>
                {COUNTRIES.map(([n, c]) => (
                  <option key={c} value={n}>{n}</option>
                ))}
              </select>
              <input className="field-luxe" placeholder="Event name" value={form.event_name} onChange={set("event_name")} />

              <label className="text-xs font-semibold text-charcoal/50">Total Guests
                <input type="number" min="1" className="field-luxe mt-1" placeholder="e.g. 20" value={form.total_guests} onChange={set("total_guests")} />
              </label>
              <label className="text-xs font-semibold text-charcoal/50">Bedrooms Required
                <input type="number" min="1" className="field-luxe mt-1" placeholder="e.g. 20" value={form.rooms_required} onChange={set("rooms_required")} />
              </label>
              <label className="text-xs font-semibold text-charcoal/50">Max Guests Per Unit
                <input type="number" min="1" className="field-luxe mt-1" placeholder="e.g. 4" value={form.max_guests_per_unit} onChange={set("max_guests_per_unit")} />
              </label>
              <label className="text-xs font-semibold text-charcoal/50">Preferred Location
                <select className="field-luxe mt-1 w-full" value={form.preferred_location} onChange={set("preferred_location")}>
                  <option value="">Any location</option>
                  {ACTIVE_LOCATIONS.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </label>
              <label className="text-xs font-semibold text-charcoal/50">Check-in
                <input type="date" className="field-luxe mt-1" value={form.arrival} onChange={set("arrival")} />
              </label>
              <label className="text-xs font-semibold text-charcoal/50">Check-out
                <input type="date" className="field-luxe mt-1" value={form.departure} onChange={set("departure")} />
              </label>

              {/* Accommodation preference — radio cards */}
              <div className="sm:col-span-2">
                <p className="mb-1.5 text-xs font-semibold text-charcoal/50">Accommodation Preference</p>
                <div className="grid grid-cols-1 gap-2">
                  {ACCOM_PREFS.map((o) => (
                    <button key={o.value} type="button"
                      onClick={() => setForm((f) => ({ ...f, accommodation_preference: o.value }))}
                      className={`rounded-xl border p-3 text-left transition ${
                        form.accommodation_preference === o.value
                          ? "border-gold bg-gold/5 ring-1 ring-gold/40"
                          : "border-charcoal/10 bg-white hover:border-gold/40"}`}>
                      <span className="flex items-center justify-between">
                        <span className="text-sm font-bold text-charcoal">{o.title}</span>
                        <span className={`h-3.5 w-3.5 rounded-full border-2 ${
                          form.accommodation_preference === o.value
                            ? "border-gold bg-gold" : "border-charcoal/25"}`} />
                      </span>
                      <span className="mt-0.5 block text-xs text-charcoal/55">{o.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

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
