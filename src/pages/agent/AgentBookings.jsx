import { useEffect, useState } from "react";
import { CheckCircle2, FileText, XCircle, Pencil, Trash2, Repeat, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import {
  listBookings, cancelBooking, removeBookingItem, updateBookingItem,
  replaceBookingItem, listGroups, groupAvailability, chf,
} from "../../services/booking.js";
import { getAllProperties } from "../../services/properties.js";
import { supabase } from "../../lib/supabase.js";
import { Link } from "react-router-dom";

export default function AgentBookings({ admin = false }) {
  const { agent, loading: authLoading } = useAuth();
  const [rows, setRows] = useState(null);
  const [pmap, setPmap] = useState({});
  const [editing, setEditing] = useState(null); // item being edited
  const [replacing, setReplacing] = useState(null); // item being replaced
  const [eForm, setEForm] = useState({ in: "", out: "", units: 1 });

  async function onRemoveItem(b, it) {
    if (!window.confirm(`Remove "${it.property_title}" from booking ${b.reference}? Its dates will be released.`)) return;
    try { await removeBookingItem(it.id); reload(); }
    catch (e) { alert("Error: " + (e.message || e)); }
  }

  async function onSaveEdit(it) {
    try {
      await updateBookingItem(it.id, eForm.in, eForm.out, Number(eForm.units) || 1);
      setEditing(null); reload();
    } catch (e) { alert("Error: " + (e.message || e)); }
  }

  const reload = () => {
    if (admin) listBookings().then(setRows).catch(() => setRows([]));
    else if (agent?.id) listBookings({ agentId: agent.id }).then(setRows).catch(() => setRows([]));
  };
  useEffect(() => { reload(); /* eslint-disable-next-line */ }, [agent?.id, admin]);

  useEffect(() => {
    const ids = [...new Set((rows || []).flatMap((b) =>
      (b.booking_items || []).map((i) => i.property_id)).filter(Boolean))];
    if (!ids.length) return;
    supabase
      .from("properties")
      .select("id,slug,bedrooms,bathrooms,location,property_images(url,sort_order)")
      .in("id", ids)
      .then(({ data }) => {
        const m = {};
        (data || []).forEach((p) => {
          const img = (p.property_images || [])
            .sort((a, b) => a.sort_order - b.sort_order)[0]?.url;
          m[p.id] = { ...p, img };
        });
        setPmap(m);
      });
  }, [rows]);

  async function onCancel(b) {
    if (!window.confirm(`Cancel booking ${b.reference}? Dates will be released.`)) return;
    try { await cancelBooking(b.id); reload(); }
    catch (e) { alert("Error: " + (e.message || e)); }
  }

  if (!admin && !authLoading && !agent)
    return <div className="p-8"><div className="card-luxe p-10 text-center text-charcoal/60">
      Agent profile not found — please ask the admin to approve your account.</div></div>;
  if (!rows) return <div className="p-8 text-charcoal/50">Loading…</div>;

  return (
    <div className="p-6 lg:p-8">
      <h1 className="mb-6 font-serif text-2xl font-bold text-charcoal">
        {admin ? "All Bookings" : "My Bookings"}
      </h1>
      {rows.length === 0 ? (
        <div className="card-luxe p-10 text-center text-charcoal/55">No bookings yet.</div>
      ) : (
        <div className="space-y-4">
          {rows.map((b) => (
            <div key={b.id} className="card-luxe overflow-hidden">
              <div className="flex flex-wrap items-center gap-2 border-b border-charcoal/[0.06] bg-cloud px-4 py-3 sm:gap-3 sm:px-5">
                <CheckCircle2 className="h-5 w-5 text-gold" />
                <span className="font-bold text-charcoal">{b.reference}</span>
                {admin && b.agents?.name && (
                  <span className="text-sm text-charcoal/55">Agent: {b.agents.name}</span>
                )}
                {b.delegations?.name && (
                  <span className="text-sm text-charcoal/55">· {b.delegations.name}</span>
                )}
                <span className="flex-1" />
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                  b.status === "Confirmed" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>
                  {b.status}
                </span>
                <span className="font-serif text-lg font-bold text-charcoal">{chf(b.total_minor)}</span>
                {b.status === "Confirmed" && (
                  <button onClick={() => onCancel(b)}
                    className="flex items-center gap-1 rounded-full border border-red-200 px-3 py-1 text-xs font-bold text-red-600 hover:bg-red-50">
                    <XCircle className="h-3.5 w-3.5" /> Cancel
                  </button>
                )}
              </div>
              <div className="divide-y divide-charcoal/[0.06]">
                {(b.booking_items || []).map((it) => {
                  const p = pmap[it.property_id] || {};
                  return (
                    <div key={it.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                      {p.img && (
                        p.slug
                          ? <Link to={`/property/${p.slug}`}>
                              <img src={p.img} alt="" className="h-14 w-20 shrink-0 rounded-lg object-cover" />
                            </Link>
                          : <img src={p.img} alt="" className="h-14 w-20 shrink-0 rounded-lg object-cover" />
                      )}
                      <div className="min-w-0 flex-1">
                        {p.slug ? (
                          <Link to={`/property/${p.slug}`}
                            className="font-bold text-charcoal hover:text-gold">
                            {it.property_title}
                          </Link>
                        ) : (
                          <span className="font-bold text-charcoal">{it.property_title}</span>
                        )}
                        <p className="text-xs text-charcoal/50">
                          {p.location || ""}
                          {p.bedrooms ? ` · ${p.bedrooms} bed` : ""}
                          {p.bathrooms ? ` · ${p.bathrooms} bath` : ""}
                          {it.group_name ? ` · ${it.group_name}` : ""}
                        </p>
                        <p className="text-xs font-semibold text-charcoal/60">
                          {it.check_in} → {it.check_out} · {it.units} unit{it.units > 1 ? "s" : ""}
                          {it.guests ? ` · ${it.guests} guests` : ""}
                        </p>
                      </div>
                      <span className="font-bold text-charcoal">{chf(it.line_total_minor)}</span>
                      {b.status === "Confirmed" && editing !== it.id && (
                        <span className="flex gap-2">
                          <button title="Edit dates / units"
                            onClick={() => { setEditing(it.id);
                              setEForm({ in: it.check_in, out: it.check_out, units: it.units }); }}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-charcoal/10 text-charcoal/60 hover:border-gold hover:text-gold">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button title="Replace with another property"
                            onClick={() => setReplacing(it)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-charcoal/10 text-charcoal/60 hover:border-gold hover:text-gold">
                            <Repeat className="h-3.5 w-3.5" />
                          </button>
                          <button title="Remove from booking"
                            onClick={() => onRemoveItem(b, it)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-500 hover:bg-red-50">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      )}
                      {editing === it.id && (
                        <div className="flex w-full flex-wrap items-end gap-2 rounded-xl bg-cloud p-3">
                          <label className="text-[11px] font-bold text-charcoal/50">Check-in
                            <input type="date" className="field-luxe mt-1 py-2" value={eForm.in}
                              onChange={(e) => setEForm({ ...eForm, in: e.target.value })} />
                          </label>
                          <label className="text-[11px] font-bold text-charcoal/50">Check-out
                            <input type="date" className="field-luxe mt-1 py-2" value={eForm.out}
                              onChange={(e) => setEForm({ ...eForm, out: e.target.value })} />
                          </label>
                          <label className="text-[11px] font-bold text-charcoal/50">Units
                            <input type="number" min="1" className="field-luxe mt-1 w-20 py-2" value={eForm.units}
                              onChange={(e) => setEForm({ ...eForm, units: e.target.value })} />
                          </label>
                          <button onClick={() => onSaveEdit(it)} className="btn-gold px-4 py-2 text-xs">Save</button>
                          <button onClick={() => setEditing(null)} className="btn-outline px-4 py-2 text-xs">Cancel</button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {(b.invoices || []).map((inv) => (
                <div key={inv.id} className="flex items-center gap-2 border-t border-charcoal/[0.06] px-5 py-2.5 text-sm">
                  <FileText className="h-4 w-4 text-gold" />
                  <span className="font-semibold">{inv.number}</span>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    inv.status === "Paid" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-600"}`}>
                    {inv.status}
                  </span>
                  <span className="flex-1" />
                  <span>{chf(inv.total_minor)}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      {replacing && (
        <ReplaceModal item={replacing}
          onClose={() => setReplacing(null)}
          onDone={() => { setReplacing(null); reload(); }} />
      )}
    </div>
  );
}

/* ---- Replace a booked property with another one (same dates) ---- */
function ReplaceModal({ item, onClose, onDone }) {
  const [list, setList] = useState([]);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(null);
  const [groups, setGroups] = useState([]);
  const [groupId, setGroupId] = useState("");
  const [units, setUnits] = useState(item.units || 1);
  const [free, setFree] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getAllProperties().then((ps) =>
      setList(ps.filter((p) => p.visibleAgents !== false && !p.archivedAt)));
  }, []);

  useEffect(() => {
    if (!sel) return;
    listGroups(sel.id).then((gs) => {
      setGroups(gs);
      setGroupId(gs[0]?.id || "");
    });
  }, [sel]);

  useEffect(() => {
    if (groupId)
      groupAvailability(groupId, item.check_in, item.check_out)
        .then(setFree).catch(() => setFree(null));
    else setFree(null);
  }, [groupId]);

  const filtered = q.length >= 2
    ? list.filter((p) =>
        `${p.title} ${p.location} ${p.address || ""}`.toLowerCase().includes(q.toLowerCase()))
    : [];

  const doReplace = async () => {
    setSaving(true);
    try {
      await replaceBookingItem(item.id, groupId, Number(units) || 1);
      onDone();
    } catch (e) { alert("Error: " + (e.message || e)); }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-lift">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-serif text-lg font-bold text-charcoal">Replace Property</h3>
          <button onClick={onClose}><X className="h-5 w-5 text-charcoal/50" /></button>
        </div>
        <p className="mb-3 text-sm text-charcoal/60">
          Replacing <b className="text-charcoal">{item.property_title}</b> for{" "}
          {item.check_in} → {item.check_out}. Old dates release and the new
          property books in one step.
        </p>

        {!sel ? (
          <>
            <input autoFocus className="field-luxe w-full"
              placeholder="Search replacement property…"
              value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-charcoal/10">
              {filtered.slice(0, 20).map((p) => (
                <button key={p.id} onClick={() => setSel(p)}
                  className="flex w-full items-center gap-3 border-b border-charcoal/[0.05] px-3 py-2.5 text-left hover:bg-cloud">
                  {p.gallery?.[0]?.url && (
                    <img src={p.gallery[0].url} alt="" className="h-10 w-14 rounded object-cover" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-charcoal">{p.title}</span>
                    <span className="block truncate text-xs text-charcoal/50">
                      {p.location} · {p.bedrooms} bed
                    </span>
                  </span>
                </button>
              ))}
              {q.length >= 2 && filtered.length === 0 && (
                <p className="px-3 py-4 text-sm text-charcoal/45">No match.</p>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3 rounded-xl bg-cloud p-3">
              {sel.gallery?.[0]?.url && (
                <img src={sel.gallery[0].url} alt="" className="h-12 w-16 rounded-lg object-cover" />
              )}
              <div className="flex-1">
                <p className="text-sm font-bold text-charcoal">{sel.title}</p>
                <p className="text-xs text-charcoal/50">{sel.location}</p>
              </div>
              <button onClick={() => { setSel(null); setGroups([]); setGroupId(""); }}
                className="text-xs font-bold text-gold hover:underline">Change</button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-charcoal/50">Room / Unit
                <select className="field-luxe mt-1 w-full" value={groupId}
                  onChange={(e) => setGroupId(e.target.value)}>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>{g.name} — sleeps {g.capacity}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-charcoal/50">Units
                <input type="number" min="1" className="field-luxe mt-1" value={units}
                  onChange={(e) => setUnits(e.target.value)} />
              </label>
            </div>
            {free != null && (
              <p className={`mt-2 text-xs font-bold ${
                free >= Number(units) ? "text-emerald-600" : "text-red-500"}`}>
                {free} unit{free === 1 ? "" : "s"} available for these dates
              </p>
            )}
            {groups.length === 0 && (
              <p className="mt-2 text-xs text-charcoal/50">
                No bookable rooms/units configured on this property.
              </p>
            )}
            <button disabled={saving || !groupId} onClick={doReplace}
              className="btn-gold mt-4 w-full py-3">
              <Repeat className="h-4 w-4" /> {saving ? "Replacing…" : "Confirm Replace"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
