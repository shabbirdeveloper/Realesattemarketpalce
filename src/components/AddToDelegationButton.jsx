import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { refreshPropertyStages } from "../hooks/useProperties.js";
import { displayLogin } from "../utils/username.js";
import { Link, useNavigate } from "react-router-dom";
import { Briefcase, X, Check, Plus } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { supabase } from "../lib/supabase.js";
import {
  listDelegations, addItem, listGroups, groupAvailability, delegationsWithProperty,
  removePropertyFromDelegation,
} from "../services/booking.js";

/**
 * "Add to Delegation" — lives on public property cards and detail pages.
 *  - Guest / customer  → premium register-as-agent prompt
 *  - Pending agent     → awaiting-approval notice
 *  - Approved agent    → pick (or create) a delegation and add the property
 */
export default function AddToDelegationButton({ property, variant = "icon", className = "", requestBook = false, children = null, label = "" }) {
  const { user, role, agent } = useAuth();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);

  const approved = role === "agent" && agent?.approved && !agent?.suspended_at;
  const mode =
    role === "admin" ? "admin"
    : !user || role === "customer" ? "auth"
    : approved ? "pick" : "pending";

  const onClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDone(false);
    setOpen(true);
  };

  // Vendors only view their own properties — no delegations / booking
  if (role === "vendor") return null;

  return (
    <>
      {variant === "custom" ? (
        /* caller decides the look (v30 card buttons) */
        <button type="button" onClick={onClick} aria-label={label || (requestBook ? "Request booking" : "Add to delegation")} title={label || undefined} className={className}>
          {children}
        </button>
      ) : variant === "icon" ? (
        <button onClick={onClick} aria-label="Add to delegation"
          className={`flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-charcoal shadow-soft transition hover:scale-110 hover:text-gold ${className}`}>
          <img loading="lazy" src="/delegation-icon2.png" alt="" className="h-5 w-5 object-contain" />
        </button>
      ) : (
        <button onClick={onClick} className={`${requestBook ? "btn-gold" : "btn-outline"} ${className}`}>
          {!requestBook && <img loading="lazy" src="/delegation-icon2.png" alt="" className="h-4 w-4 shrink-0 object-contain sm:h-5 sm:w-5" />}
          {/* short labels on mobile so 3 buttons fit one line */}
          <span className="sm:hidden">{requestBook ? "Request" : "Delegation"}</span>
          <span className="hidden sm:inline">{requestBook ? "Request Book" : "Add to Delegation"}</span>
        </button>
      )}

      {/* Portal to <body>: a parent with a transform (e.g. the hero search card)
          would otherwise trap this "fixed" popup inside itself. */}
      {open && createPortal(
        <div data-keep-search className="fixed inset-0 z-[70] flex items-center justify-center bg-charcoal/50 p-4"
          onClick={(e) => e.stopPropagation()}>
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-lift">
            <div className="flex items-center justify-between border-b border-charcoal/[0.06] px-5 py-4">
              <h3 className="font-serif text-lg font-bold text-charcoal">
                {mode === "auth" ? "Agent Access Required"
                  : mode === "pending" ? "Awaiting Approval"
                  : mode === "admin" ? "Add to Delegation (Admin)"
                  : requestBook ? "Request Book — pick delegation" : "Add to Delegation"}
              </h3>
              <button onClick={() => setOpen(false)}><X className="h-5 w-5 text-charcoal/50" /></button>
            </div>

            {mode === "auth" && (
              <div className="p-6 text-center">
                <img loading="lazy" src="/delegation-icon2.png" alt="" className="mx-auto h-12 w-12 object-contain" />
                <p className="mt-4 text-sm leading-relaxed text-charcoal/65">
                  Sign in with your agent account to manage delegation bookings.
                </p>
                <div className="mt-6 space-y-2">
                  <Link to="/agent/login" className="btn-gold w-full py-3">Sign In</Link>
                </div>
              </div>
            )}

            {mode === "pending" && (
              <p className="p-6 text-center text-sm leading-relaxed text-charcoal/65">
                Your agent registration is awaiting administrator approval.
                You will get full access once approved.
              </p>
            )}

            {mode === "admin" && (
              done ? (
                <div className="p-8 text-center">
                  <Check className="mx-auto h-10 w-10 text-gold" />
                  <p className="mt-3 font-semibold text-charcoal">Added to delegation basket</p>
                  <Link to="/admin/delegations" className="btn-gold mt-5 w-full py-3">Open Delegations</Link>
                </div>
              ) : (
                <AdminPicker property={property} onDone={() => {
                  setDone(true);
                  window.dispatchEvent(new Event("basket-changed"));
                }} />
              )
            )}

            {mode === "pick" && (
              done ? (
                <div className="p-8 text-center">
                  <Check className="mx-auto h-10 w-10 text-gold" />
                  <p className="mt-3 font-semibold text-charcoal">Added to delegation basket</p>
                  <Link to="/agent/delegations" className="btn-gold mt-5 w-full py-3">Open My Delegations</Link>
                </div>
              ) : (
                <Picker property={property} agent={agent} autoSend={requestBook} onDone={() => {
                  setDone(true);
                  window.dispatchEvent(new Event("basket-changed"));
                }} />
              )
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

/** Admin flow: pehle agent chuno, phir usi ki delegations list. */
function AdminPicker({ property, onDone }) {
  const [agents, setAgents] = useState(null);
  const [agentId, setAgentId] = useState("");

  useEffect(() => {
    supabase
      .from("agents")
      .select("id,name,email")
      .eq("approved", true)
      .is("suspended_at", null)
      .order("name")
      .then(({ data }) => setAgents(data || []));
  }, []);

  if (agents === null) return <p className="p-6 text-sm text-charcoal/50">Loading agents…</p>;
  if (agents.length === 0)
    return <p className="p-6 text-center text-sm text-charcoal/55">No approved agents yet.</p>;

  const chosen = agents.find((a) => a.id === agentId);

  // Step 2: the chosen agent's delegations (with a way back to the list)
  if (chosen) {
    return (
      <div>
        <div className="flex items-center gap-3 border-b border-charcoal/[0.06] px-5 py-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-charcoal text-sm font-bold text-white">
            {(chosen.name || "?").slice(0, 1).toUpperCase()}
          </span>
          <span className="min-w-0 flex-1">
            <b className="block truncate text-sm text-charcoal">{chosen.name}</b>
            <span className="block truncate text-xs text-charcoal/50">{displayLogin(chosen.email)}</span>
          </span>
          <button type="button" onClick={() => setAgentId("")}
            className="text-xs font-semibold text-gold underline underline-offset-4">
            Change agent
          </button>
        </div>
        <Picker key={agentId} property={property} agent={{ id: agentId }} onDone={onDone} adminLinks />
      </div>
    );
  }

  // Step 1: every approved agent shown directly — one tap to pick
  return (
    <div>
      <p className="px-5 pt-4 text-xs font-semibold text-charcoal/50">
        Agent — whose delegation should this go to?
      </p>
      <div className="max-h-[50vh] overflow-y-auto px-3 py-2">
        {agents.map((a) => (
          <button key={a.id} type="button" onClick={() => setAgentId(a.id)}
            className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-cloud">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold/15 text-sm font-bold text-gold">
              {(a.name || "?").slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <b className="block truncate text-sm text-charcoal">{a.name}</b>
              <span className="block truncate text-xs text-charcoal/50">{displayLogin(a.email)}</span>
            </span>
            <span className="text-charcoal/30">›</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Picker({ property, agent, onDone, adminLinks = false, autoSend = false }) {
  const navigate = useNavigate();
  const [dels, setDels] = useState(null);
  const [groups, setGroups] = useState([]);
  const [groupId, setGroupId] = useState("");
  const [addingId, setAddingId] = useState(null);
  const [addedIds, setAddedIds] = useState([]);
  const [inIds, setInIds] = useState([]);   // delegations that already have this property

  useEffect(() => {
    listDelegations(agent.id).then(setDels).catch(() => setDels([]));
    delegationsWithProperty(property.id, agent.id).then(setInIds).catch(() => {});
    listGroups(property.id).then((gs) => {
      setGroups(gs);
      if (gs[0]) setGroupId(gs[0].id);
    }).catch(() => {});
    // eslint-disable-next-line
  }, []);

  const inAny = (id) => addedIds.includes(id) || inIds.includes(id);

  const addTo = async (d) => {
    setAddingId(d.id);
    try {
      if (groupId && d.arrival && d.departure) {
        const free = await groupAvailability(groupId, d.arrival, d.departure);
        if (free < 1) { alert("This property is not available for these dates."); setAddingId(null); return; }
      }
      if (!adminLinks) localStorage.setItem("sp_active_delegation", d.id);
      await addItem({
        delegation_id: d.id, property_id: property.id,
        group_id: groupId || null, units: 1,
        check_in: d.arrival, check_out: d.departure,
        guests: d.total_guests || null,
      });
      setAddedIds((a) => [...a, d.id]);
      refreshPropertyStages(); // badge becomes "High Demand"
      window.dispatchEvent(new Event("basket-changed"));
      if (autoSend && !adminLinks) {
        // Request Book: jump straight into the delegation and auto-send
        // the proposal to the client (same flow as "Request to Client").
        navigate(`/agent/delegations/${d.id}?autosend=1`);
        return;
      }
    } catch (e) { alert(e.message); }
    setAddingId(null);
  };

  const removeFrom = async (d) => {
    if (!window.confirm(`Remove this property from "${d.name}"?`)) return;
    setAddingId(d.id);
    try {
      await removePropertyFromDelegation(d.id, property.id);
      setInIds((a) => a.filter((x) => x !== d.id));
      setAddedIds((a) => a.filter((x) => x !== d.id));
      window.dispatchEvent(new Event("basket-changed"));
    } catch (e) { alert(e.message); }
    setAddingId(null);
  };

  if (dels === null) return <p className="p-6 text-sm text-charcoal/50">Loading…</p>;

  return (
    <div className="p-5">
      <p className="text-sm font-semibold text-charcoal">{property.title}</p>

      {groups.length > 1 && (
        <label className="mt-3 block text-xs font-semibold text-charcoal/50">Room / Unit type
          <select className="field-luxe mt-1 w-full" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.name} — sleeps {g.capacity}</option>
            ))}
          </select>
        </label>
      )}

      {dels.length === 0 ? (
        <div className="mt-4 rounded-xl bg-cloud p-4 text-center text-sm text-charcoal/60">
          You have no delegations yet.
          <Link to={adminLinks ? "/admin/delegations" : "/agent/delegations"} className="mt-3 block font-bold text-gold hover:underline">
            + Create your first delegation
          </Link>
        </div>
      ) : (
        <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
          {dels.map((d) => {
            const added = addedIds.includes(d.id);
            const already = !added && inIds.includes(d.id);
            const noDates = !d.arrival || !d.departure;
            return (
              <div key={d.id}
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${
                  already ? "border-gold/40 bg-gold/5" : "border-charcoal/10 bg-white"}`}>
                <img loading="lazy" src="/delegation-icon2.png" alt="" className="h-6 w-6 shrink-0 object-contain" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-charcoal">{d.name}</p>
                  <p className="truncate text-xs text-charcoal/50">
                    {noDates ? "No dates set" : `${d.arrival} → ${d.departure}`}
                    {d.total_guests ? ` · ${d.total_guests} guests` : ""}
                    {d.country ? ` · ${d.country}` : ""}
                  </p>
                  {already && (
                    <p className="mt-0.5 text-[11px] font-bold text-gold">
                      ✓ Already added to this delegation
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {added ? (
                    <span className="flex items-center gap-1 text-xs font-bold text-emerald-600">
                      <Check className="h-4 w-4" /> Added
                    </span>
                  ) : noDates ? (
                    <Link to={adminLinks ? "/admin/delegations" : `/agent/delegations/${d.id}`}
                      className="whitespace-nowrap text-xs font-bold text-charcoal/45 hover:text-gold">
                      Set dates →
                    </Link>
                  ) : (
                    <button onClick={() => addTo(d)} disabled={addingId === d.id}
                      className={`whitespace-nowrap px-3 py-1.5 text-xs ${already ? "btn-outline" : "btn-gold"}`}>
                      <Plus className="h-3.5 w-3.5" /> {addingId === d.id ? "…" : already ? "Add again" : "Add"}
                    </button>
                  )}
                  {(already || added) && (
                    <button onClick={() => removeFrom(d)} disabled={addingId === d.id}
                      className="flex items-center gap-0.5 text-[11px] font-bold text-red-500 hover:underline">
                      <X className="h-3 w-3" /> Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between text-xs">
        <Link to={adminLinks ? "/admin/delegations" : "/agent/delegations"} className="font-bold text-gold hover:underline">
          + New delegation
        </Link>
        {addedIds.length > 0 && (
          <button onClick={onDone} className="font-bold text-charcoal/60 hover:text-charcoal">
            Done
          </button>
        )}
      </div>
    </div>
  );
}

