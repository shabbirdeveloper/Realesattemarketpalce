import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Briefcase, X, Check, Plus } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import {
  listDelegations, createDelegation, addItem, listGroups, groupAvailability,
} from "../services/booking.js";

/**
 * "Add to Delegation" — lives on public property cards and detail pages.
 *  - Guest / customer  → premium register-as-agent prompt
 *  - Pending agent     → awaiting-approval notice
 *  - Approved agent    → pick (or create) a delegation and add the property
 */
export default function AddToDelegationButton({ property, variant = "icon", className = "" }) {
  const { user, role, agent } = useAuth();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);

  const approved = role === "agent" && agent?.approved && !agent?.suspended_at;
  const mode = !user || role === "customer" ? "auth" : approved ? "pick" : "pending";

  const onClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDone(false);
    setOpen(true);
  };

  return (
    <>
      {variant === "icon" ? (
        <button onClick={onClick} aria-label="Add to delegation"
          className={`flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-charcoal shadow-soft transition hover:scale-110 hover:text-gold ${className}`}>
          <Briefcase className="h-5 w-5" />
        </button>
      ) : (
        <button onClick={onClick} className={`btn-outline ${className}`}>
          <Briefcase className="h-5 w-5" /> Add to Delegation
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-charcoal/50 p-4"
          onClick={(e) => e.stopPropagation()}>
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-lift">
            <div className="flex items-center justify-between border-b border-charcoal/[0.06] px-5 py-4">
              <h3 className="font-serif text-lg font-bold text-charcoal">
                {mode === "auth" ? "Agent Access Required" : mode === "pending" ? "Awaiting Approval" : "Add to Delegation"}
              </h3>
              <button onClick={() => setOpen(false)}><X className="h-5 w-5 text-charcoal/50" /></button>
            </div>

            {mode === "auth" && (
              <div className="p-6 text-center">
                <Briefcase className="mx-auto h-10 w-10 text-gold" />
                <p className="mt-4 text-sm leading-relaxed text-charcoal/65">
                  Register as an Agent to access complete property details and
                  manage delegation bookings.
                </p>
                <div className="mt-6 space-y-2">
                  <Link to="/agent/signup" className="btn-gold w-full py-3">Register as Agent</Link>
                  <Link to="/agent/login" className="btn-outline w-full py-3">Already Registered? Login</Link>
                </div>
              </div>
            )}

            {mode === "pending" && (
              <p className="p-6 text-center text-sm leading-relaxed text-charcoal/65">
                Your agent registration is awaiting administrator approval.
                You will get full access once approved.
              </p>
            )}

            {mode === "pick" && (
              done ? (
                <div className="p-8 text-center">
                  <Check className="mx-auto h-10 w-10 text-gold" />
                  <p className="mt-3 font-semibold text-charcoal">Added to delegation basket</p>
                  <Link to="/agent/delegations" className="btn-gold mt-5 w-full py-3">Open My Delegations</Link>
                </div>
              ) : (
                <Picker property={property} agent={agent} onDone={() => {
                  setDone(true);
                  window.dispatchEvent(new Event("basket-changed"));
                }} />
              )
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Picker({ property, agent, onDone }) {
  const [dels, setDels] = useState(null);
  const [delId, setDelId] = useState(localStorage.getItem("sp_active_delegation") || "");
  const [newName, setNewName] = useState("");
  const [groups, setGroups] = useState([]);
  const [groupId, setGroupId] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [units, setUnits] = useState(1);
  const [guests, setGuests] = useState("");
  const [remaining, setRemaining] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listDelegations(agent.id).then((d) => {
      setDels(d);
      if (!delId && d[0]) setDelId(d[0].id);
    }).catch(() => setDels([]));
    listGroups(property.id).then((gs) => {
      setGroups(gs);
      if (gs.length === 1) setGroupId(gs[0].id);
    }).catch(() => {});
    // eslint-disable-next-line
  }, []);

  useEffect(() => {
    const d = (dels || []).find((x) => x.id === delId);
    if (d) { setCheckIn(d.arrival || ""); setCheckOut(d.departure || ""); }
  }, [delId, dels]);

  useEffect(() => {
    if (groupId && checkIn && checkOut && checkOut > checkIn)
      groupAvailability(groupId, checkIn, checkOut).then(setRemaining).catch(() => {});
    else setRemaining(null);
  }, [groupId, checkIn, checkOut]);

  const add = async () => {
    setSaving(true);
    try {
      let id = delId;
      if (id === "__new__" || !id) {
        if (!newName.trim()) { alert("Delegation ka naam likhen."); setSaving(false); return; }
        const d = await createDelegation({ agent_id: agent.id, name: newName.trim() });
        id = d.id;
      }
      if (!checkIn || !checkOut || checkOut <= checkIn) {
        alert("Sahi check-in / check-out dates chunen."); setSaving(false); return;
      }
      localStorage.setItem("sp_active_delegation", id);
      await addItem({
        delegation_id: id, property_id: property.id,
        group_id: groupId || null, units: Number(units) || 1,
        check_in: checkIn, check_out: checkOut,
        guests: guests ? Number(guests) : null,
      });
      onDone();
    } catch (e) { alert(e.message); }
    setSaving(false);
  };

  if (dels === null) return <p className="p-6 text-sm text-charcoal/50">Loading…</p>;

  return (
    <div className="space-y-3 p-5">
      <p className="text-sm font-semibold text-charcoal">{property.title}</p>

      <label className="block text-xs font-semibold text-charcoal/50">Delegation
        <select className="field-luxe mt-1 w-full" value={delId} onChange={(e) => setDelId(e.target.value)}>
          {dels.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          <option value="__new__">+ New delegation…</option>
        </select>
      </label>
      {(delId === "__new__" || dels.length === 0) && (
        <input className="field-luxe w-full" placeholder="New delegation name"
          value={newName} onChange={(e) => setNewName(e.target.value)} />
      )}

      {groups.length > 0 && (
        <label className="block text-xs font-semibold text-charcoal/50">Room / Unit type
          <select className="field-luxe mt-1 w-full" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            <option value="">Select…</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.name} — sleeps {g.capacity}</option>
            ))}
          </select>
        </label>
      )}

      <div className="grid grid-cols-2 gap-3">
        <label className="text-xs font-semibold text-charcoal/50">Check-in
          <input type="date" className="field-luxe mt-1" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
        </label>
        <label className="text-xs font-semibold text-charcoal/50">Check-out
          <input type="date" className="field-luxe mt-1" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
        </label>
        <label className="text-xs font-semibold text-charcoal/50">Units / rooms
          <input type="number" min="1" className="field-luxe mt-1" value={units} onChange={(e) => setUnits(e.target.value)} />
        </label>
        <label className="text-xs font-semibold text-charcoal/50">Guests
          <input type="number" min="1" className="field-luxe mt-1" value={guests} onChange={(e) => setGuests(e.target.value)} />
        </label>
      </div>

      {remaining != null && (
        <p className={`text-xs font-bold ${remaining >= units ? "text-emerald-600" : "text-red-500"}`}>
          {remaining === 0 ? "Sold out for these dates" : `${remaining} available for these dates`}
        </p>
      )}

      <button disabled={saving} onClick={add} className="btn-gold w-full py-3">
        <Plus className="h-4 w-4" /> {saving ? "Adding…" : "Add to Basket"}
      </button>
    </div>
  );
}
