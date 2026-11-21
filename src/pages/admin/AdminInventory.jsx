import { useEffect, useState } from "react";
import { Hotel, Plus, Save, Eye, EyeOff } from "lucide-react";
import { getAllProperties } from "../../services/properties.js";
import {
  listGroups, saveGroup, saveRate, ensureDefaultGroup,
  updatePropertyBookingSettings, chf,
} from "../../services/booking.js";

/**
 * Admin — Booking Setup: per-property visibility switches, booking mode,
 * inventory groups (rooms/units) and base rates. Fully additive UI; the
 * classic property editor stays untouched.
 */
export default function AdminInventory() {
  const [props, setProps] = useState([]);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(null);

  useEffect(() => { getAllProperties().then(setProps); }, []);

  const filtered = props.filter((p) =>
    `${p.title} ${p.location} ${p.propertyType}`.toLowerCase().includes(q.toLowerCase())
  ).slice(0, 50);

  return (
    <div className="p-6 lg:p-8">
      <h1 className="mb-1 font-serif text-2xl font-bold text-charcoal">Booking Setup</h1>
      <p className="mb-6 text-sm text-charcoal/55">
        Visibility, instant booking, rooms/units and nightly rates — per property.
      </p>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px,1fr]">
        <div className="card-luxe overflow-hidden">
          <div className="p-3">
            <input className="field-luxe w-full" placeholder="Search property…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="max-h-[70vh] divide-y divide-charcoal/[0.06] overflow-y-auto">
            {filtered.map((p) => (
              <button key={p.id} onClick={() => setSel(p)}
                className={`flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-cloud ${sel?.id === p.id ? "bg-cloud" : ""}`}>
                <span className="min-w-0 flex-1 truncate font-semibold text-charcoal">{p.title}</span>
                {p.bookingMode === "instant" && <span className="rounded bg-gold/10 px-1.5 text-[10px] font-bold text-gold">INSTANT</span>}
              </button>
            ))}
          </div>
        </div>

        {sel ? <Editor key={sel.id} property={sel} /> : (
          <div className="card-luxe flex items-center justify-center p-16 text-charcoal/45">
            Select a property to configure booking.
          </div>
        )}
      </div>
    </div>
  );
}

function Editor({ property }) {
  const [vis, setVis] = useState({
    visible_public: property.visiblePublic !== false,
    visible_agents: property.visibleAgents !== false,
    price_public: property.pricePublic !== false,
    booking_mode: property.bookingMode || "enquiry",
  });
  const [groups, setGroups] = useState([]);
  const [saving, setSaving] = useState(false);
  const [gForm, setGForm] = useState({ name: "", quantity: 1, capacity: 2, price: "" });

  const load = () => listGroups(property.id).then(setGroups).catch(() => setGroups([]));
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [property.id]);

  const saveVis = async () => {
    setSaving(true);
    try { await updatePropertyBookingSettings(property.id, vis); alert("Saved."); }
    catch (e) { alert(e.message); }
    setSaving(false);
  };

  const addDefault = async () => {
    try { await ensureDefaultGroup(property.id); load(); }
    catch (e) { alert(e.message); }
  };

  const addGroup = async (e) => {
    e.preventDefault();
    if (!gForm.name.trim()) return;
    try {
      const g = await saveGroup({
        property_id: property.id, name: gForm.name.trim(),
        quantity: Number(gForm.quantity) || 1, capacity: Number(gForm.capacity) || 2,
      });
      if (gForm.price) await saveRate(g.id, Math.round(parseFloat(gForm.price) * 100));
      setGForm({ name: "", quantity: 1, capacity: 2, price: "" });
      load();
    } catch (err) { alert(err.message); }
  };

  const updateRate = async (g) => {
    const v = window.prompt(`Nightly rate (CHF) for "${g.name}":`,
      g.rate_cards?.find((r) => r.active)?.price_minor / 100 || "");
    if (v == null || v === "") return;
    try { await saveRate(g.id, Math.round(parseFloat(v) * 100)); load(); }
    catch (e) { alert(e.message); }
  };

  const Toggle = ({ k, label }) => (
    <button onClick={() => setVis((s) => ({ ...s, [k]: !s[k] }))}
      className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold transition ${
        vis[k] ? "border-gold/40 bg-gold/5 text-charcoal" : "border-charcoal/10 bg-cloud text-charcoal/50"}`}>
      {label}
      {vis[k] ? <Eye className="h-4 w-4 text-gold" /> : <EyeOff className="h-4 w-4" />}
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="card-luxe p-5">
        <h2 className="font-serif text-lg font-bold uppercase text-charcoal">{property.title}</h2>
        <p className="text-sm text-charcoal/50">{property.location} · {property.propertyType}</p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Toggle k="visible_public" label="Visible to public" />
          <Toggle k="visible_agents" label="Visible to agents" />
          <Toggle k="price_public" label="Price shown publicly" />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="text-sm font-semibold text-charcoal/60">Booking mode:</label>
          <select className="field-luxe w-auto" value={vis.booking_mode}
            onChange={(e) => setVis((s) => ({ ...s, booking_mode: e.target.value }))}>
            <option value="enquiry">Enquiry only</option>
            <option value="instant">Instant booking (agents)</option>
          </select>
          <button disabled={saving} onClick={saveVis} className="btn-gold px-4 py-2 text-sm">
            <Save className="h-4 w-4" /> Save Settings
          </button>
        </div>
      </div>

      <div className="card-luxe p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-serif text-lg font-bold text-charcoal">
            <Hotel className="h-5 w-5 text-gold" /> Rooms / Units
          </h3>
          {groups.length === 0 && (
            <button onClick={addDefault} className="btn-outline px-3 py-1.5 text-xs">
              <Plus className="h-3.5 w-3.5" /> Entire Property (1 unit)
            </button>
          )}
        </div>

        {groups.length === 0 ? (
          <p className="text-sm text-charcoal/50">
            No inventory yet. Add "Entire Property" for a single-unit listing, or create room types below (for hotels).
          </p>
        ) : (
          <div className="divide-y divide-charcoal/[0.06]">
            {groups.map((g) => {
              const rate = (g.rate_cards || []).find((r) => r.active);
              return (
                <div key={g.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <span className="font-bold text-charcoal">{g.name}</span>
                  <span className="text-charcoal/50">{g.quantity} unit{g.quantity > 1 ? "s" : ""} · sleeps {g.capacity}</span>
                  <span className="flex-1" />
                  <span className="font-semibold">{rate ? `${chf(rate.price_minor)} / ${rate.basis}` : "no rate"}</span>
                  <button onClick={() => updateRate(g)} className="btn-outline px-3 py-1 text-xs">Set Rate</button>
                </div>
              );
            })}
          </div>
        )}

        <form onSubmit={addGroup} className="mt-4 grid grid-cols-2 gap-3 border-t border-charcoal/[0.06] pt-4 sm:grid-cols-5">
          <input className="field-luxe sm:col-span-2" placeholder="Room type name (e.g. Standard Double)"
            value={gForm.name} onChange={(e) => setGForm((f) => ({ ...f, name: e.target.value }))} />
          <input className="field-luxe" type="number" min="1" placeholder="Qty"
            value={gForm.quantity} onChange={(e) => setGForm((f) => ({ ...f, quantity: e.target.value }))} />
          <input className="field-luxe" type="number" min="1" placeholder="Sleeps"
            value={gForm.capacity} onChange={(e) => setGForm((f) => ({ ...f, capacity: e.target.value }))} />
          <div className="flex gap-2">
            <input className="field-luxe flex-1" type="number" min="0" step="0.01" placeholder="CHF/night"
              value={gForm.price} onChange={(e) => setGForm((f) => ({ ...f, price: e.target.value }))} />
            <button className="btn-gold px-3"><Plus className="h-4 w-4" /></button>
          </div>
        </form>
      </div>
    </div>
  );
}
