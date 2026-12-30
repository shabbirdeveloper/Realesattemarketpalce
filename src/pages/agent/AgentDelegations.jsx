import { EVENT_DATES } from "../../config/event.js";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import Ic from "../../components/v35/Ic.jsx";
import { Tip } from "../../components/v40/bits.jsx";
import { Flag } from "../../components/v40/Flag.jsx";
import { useProperties } from "../../hooks/useProperties.js";
import { longDay } from "../../utils/homes.js";
import { roomsSum } from "../../utils/bookings.js";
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
import { COUNTRIES } from "../../config/countries.js";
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
  const { properties } = useProperties(), byId = useMemo(() => new Map(properties.map((p) => [p.id, p])), [properties]);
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
    <div className="v35 mx-auto w-full max-w-[1288px] px-5 md:px-6 vpage">
      <p className="veyebrow">Your account</p>
      <div className="vsec-head">
        <div><h1>Delegations<Tip text="One delegation for each client or country: its homes, the proposal, the offers and the documents are all inside." /></h1><span className="vcount">Group bookings for your clients and events.</span></div>
        <button type="button" onClick={() => setOpen(true)} className="vbtn gold dadd"><Ic n="plus" />New delegation</button>
      </div>
      <Link className="nband" to="/agent/planner"><Ic n="ask" /><span><b>Write what the delegation needs</b><small>For example 1 x 2-bedroom and 3 x 3-bedroom, 15 minutes walk. You get a calculated proposal.</small></span><Ic n="right" /></Link>

      {loading ? (
        <p className="vcount">Loading…</p>
      ) : rows.length === 0 ? (
        <div className="vempty"><p>No delegations yet. Create one for each client or country.</p><button type="button" className="vbtn gold" onClick={() => setOpen(true)}>New delegation</button></div>
      ) : (
        <div className="dgrid">
          {rows.map((d) => {
            const items = (d.delegation_items || []).filter((i) => i.status === "selected"), booked = (d.delegation_items || []).filter((i) => i.status === "booked").length;
            const homes = [...new Set((d.delegation_items || []).filter((i) => i.status !== "removed").map((i) => i.property_id))].map((id) => byId.get(id)).filter(Boolean);
            const fact = (t, v) => <span><small>{t}</small><b className={v ? "" : "none"}>{v || "To add"}</b></span>;
            return (
              <div key={d.id} className="relative">
                <Link to={`/agent/delegations/${d.id}`} className="dcard">
                  <span className="dtop"><Flag d={d} /><span><strong>{d.name}</strong><small>{d.country || "Country to add"}</small></span></span>
                  <span className="dline"><Ic n="guests" /><b className={d.client_name ? "" : "none"}>{d.client_name || "To add"}</b><small>Client</small></span>
                  <span className="dfacts">{fact("Check-in", d.arrival && longDay(d.arrival).replace(/([A-Z][a-z]{2})[a-z]*/, "$1"))}{fact("Check-out", d.departure && longDay(d.departure).replace(/([A-Z][a-z]{2})[a-z]*/, "$1"))}{fact("Guests", d.total_guests)}</span>
                  <span className={`dsel ${items.length ? "on" : ""}`}>{items.length} selected{booked > 0 ? ` · ${booked} booked` : ""}</span>
                  {homes.length > 0 && <span className="drooms">{roomsSum(homes)}</span>}
                </Link>
                <button type="button" className="vx ddel" onClick={(e) => remove(e, d)} aria-label={`Delete ${d.name}`} title="Delete this delegation"><Ic n="bin" /></button>
              </div>
            );
          })}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-charcoal/50 p-4">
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
