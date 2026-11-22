import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, CalendarDays, Ban, Trash2, XCircle } from "lucide-react";
import { getAllProperties } from "../../services/properties.js";
import {
  getPropertyCalendar, listGroups, blockDates, unblockReservation, cancelBooking,
} from "../../services/booking.js";

const iso = (d) => d.toISOString().slice(0, 10);
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

export default function AdminCalendar() {
  const [props, setProps] = useState([]);
  const [search, setSearch] = useState("");
  const [sel, setSel] = useState(null);           // selected property
  const [groups, setGroups] = useState([]);
  const today = new Date();
  const [ym, setYm] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [blk, setBlk] = useState({ group: "", from: "", to: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    getAllProperties().then((list) =>
      setProps([...list].sort((a, b) => a.title.localeCompare(b.title)))
    );
  }, []);

  const monthStart = new Date(ym.y, ym.m, 1);
  const monthEnd = new Date(ym.y, ym.m + 1, 1);

  async function load(p = sel) {
    if (!p) return;
    setLoading(true);
    try {
      const [cal, grs] = await Promise.all([
        getPropertyCalendar(p.id, iso(monthStart), iso(monthEnd)),
        listGroups(p.id),
      ]);
      setRows(cal);
      setGroups(grs);
      if (!blk.group && grs[0]) setBlk((b) => ({ ...b, group: grs[0].id }));
    } finally { setLoading(false); }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [sel, ym.y, ym.m]);

  // per-day summary
  const days = useMemo(() => {
    const out = [];
    const first = new Date(ym.y, ym.m, 1);
    const pad = (first.getDay() + 6) % 7; // Monday first
    for (let i = 0; i < pad; i++) out.push(null);
    const n = new Date(ym.y, ym.m + 1, 0).getDate();
    for (let d = 1; d <= n; d++) {
      const day = iso(new Date(Date.UTC(ym.y, ym.m, d)));
      let booked = 0, blocked = 0;
      for (const r of rows) {
        if (r.status === "Cancelled") continue;
        if (day >= r.check_in && day < r.check_out) {
          if (r.kind === "booking") booked++; else blocked++;
        }
      }
      out.push({ d, day, booked, blocked });
    }
    return out;
  }, [rows, ym]);

  const filtered = props.filter((p) =>
    p.title.toLowerCase().includes(search.toLowerCase()));

  async function doBlock(e) {
    e.preventDefault();
    if (!blk.group || !blk.from || !blk.to) return;
    setBusy(true); setMsg("");
    try {
      const r = await blockDates(blk.group, blk.from, blk.to, blk.note);
      setMsg(`Blocked ${r.blocked} unit(s)${r.skipped ? `, ${r.skipped} skipped (already booked)` : ""}.`);
      setBlk((b) => ({ ...b, from: "", to: "", note: "" }));
      await load();
    } catch (err) { setMsg("Error: " + (err.message || err)); }
    finally { setBusy(false); }
  }

  async function doUnblock(id) {
    if (!window.confirm("Remove this block and free the dates?")) return;
    await unblockReservation(id); await load();
  }

  async function doCancel(bookingId, ref) {
    if (!window.confirm(`Cancel booking ${ref}? Dates will become available again.`)) return;
    try { await cancelBooking(bookingId); await load(); }
    catch (err) { alert("Error: " + (err.message || err)); }
  }

  // de-duplicate the list (blocks create one row per unit)
  const listRows = rows;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 font-serif text-2xl font-bold text-charcoal">
          <CalendarDays className="h-6 w-6 text-gold" /> Availability Calendar
        </h1>
      </div>

      {/* Property picker */}
      <div className="card-luxe mt-5 p-4">
        <input className="field-luxe w-full" placeholder="Search property by name…"
          value={search} onChange={(e) => setSearch(e.target.value)} />
        {search && !sel?.title?.toLowerCase().includes(search.toLowerCase()) && (
          <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-charcoal/10">
            {filtered.slice(0, 30).map((p) => (
              <button key={p.id} onClick={() => { setSel(p); setSearch(p.title); setBlk((b) => ({ ...b, group: "" })); }}
                className="block w-full px-4 py-2 text-left text-sm hover:bg-cloud">
                {p.title} <span className="text-charcoal/40">· {p.location}</span>
              </button>
            ))}
            {filtered.length === 0 && <p className="px-4 py-3 text-sm text-charcoal/45">No match</p>}
          </div>
        )}
      </div>

      {sel && (
        <>
          {/* Month nav */}
          <div className="mt-6 flex items-center justify-between">
            <button className="btn-outline px-3 py-1.5"
              onClick={() => setYm(({ y, m }) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }))}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="font-serif text-xl font-bold text-charcoal">
              {MONTHS[ym.m]} {ym.y} <span className="ml-2 text-sm font-normal text-charcoal/50">— {sel.title}</span>
            </h2>
            <button className="btn-outline px-3 py-1.5"
              onClick={() => setYm(({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }))}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Grid */}
          <div className="card-luxe mt-4 p-4">
            {loading ? (
              <p className="py-8 text-center text-charcoal/50">Loading…</p>
            ) : (
              <>
                <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold uppercase tracking-wide text-charcoal/45">
                  {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map((d) => <div key={d} className="py-1">{d}</div>)}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {days.map((c, i) => c === null ? <div key={i} /> : (
                    <div key={i}
                      className={`min-h-[64px] rounded-lg border p-1.5 text-left ${
                        c.booked ? "border-gold/60 bg-gold/10"
                        : c.blocked ? "border-charcoal/20 bg-charcoal/5"
                        : "border-charcoal/10 bg-white"}`}>
                      <p className="text-xs font-bold text-charcoal">{c.d}</p>
                      {c.booked > 0 && (
                        <p className="mt-1 rounded bg-gold px-1 py-0.5 text-[10px] font-bold text-white">
                          {c.booked} booked
                        </p>
                      )}
                      {c.blocked > 0 && (
                        <p className="mt-1 rounded bg-charcoal/70 px-1 py-0.5 text-[10px] font-bold text-white">
                          {c.blocked} blocked
                        </p>
                      )}
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex gap-4 text-[11px] font-semibold text-charcoal/55">
                  <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-gold" />Booked</span>
                  <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-charcoal/70" />Blocked</span>
                  <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm border border-charcoal/20 bg-white" />Free</span>
                </div>
              </>
            )}
          </div>

          {/* Block dates */}
          <div className="card-luxe mt-6 p-5">
            <h3 className="flex items-center gap-2 font-serif text-lg font-bold text-charcoal">
              <Ban className="h-5 w-5 text-gold" /> Block dates
            </h3>
            <p className="mt-1 text-sm text-charcoal/55">
              Maintenance ya bahar se aayi booking ke liye — in dates par koi book nahi kar sakega.
            </p>
            <form onSubmit={doBlock} className="mt-4 flex flex-wrap items-end gap-3">
              <label className="text-xs font-bold uppercase text-charcoal/55">
                Room / Unit
                <select className="field-luxe mt-1 block" value={blk.group}
                  onChange={(e) => setBlk({ ...blk, group: e.target.value })}>
                  {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </label>
              <label className="text-xs font-bold uppercase text-charcoal/55">
                From
                <input type="date" className="field-luxe mt-1 block" value={blk.from}
                  onChange={(e) => setBlk({ ...blk, from: e.target.value })} />
              </label>
              <label className="text-xs font-bold uppercase text-charcoal/55">
                To (check-out)
                <input type="date" className="field-luxe mt-1 block" value={blk.to}
                  onChange={(e) => setBlk({ ...blk, to: e.target.value })} />
              </label>
              <input className="field-luxe flex-1" placeholder="Note (optional)" value={blk.note}
                onChange={(e) => setBlk({ ...blk, note: e.target.value })} />
              <button className="btn-gold" disabled={busy || !blk.group || !blk.from || !blk.to}>
                {busy ? "Blocking…" : "Block"}
              </button>
            </form>
            {msg && <p className="mt-3 text-sm font-semibold text-charcoal/70">{msg}</p>}
            {groups.length === 0 && (
              <p className="mt-3 text-sm text-charcoal/50">
                Is property par inventory set nahi hai — pehle Booking Setup se group banayen.
              </p>
            )}
          </div>

          {/* Reservations this month */}
          <div className="card-luxe mt-6 p-5">
            <h3 className="font-serif text-lg font-bold text-charcoal">This month's reservations</h3>
            {listRows.length === 0 ? (
              <p className="mt-3 text-sm text-charcoal/50">Is mahine koi booking ya block nahi.</p>
            ) : (
              <div className="mt-3 divide-y divide-charcoal/10">
                {listRows.map((r) => (
                  <div key={r.reservation_id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                    <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase text-white ${
                      r.kind === "booking" ? (r.status === "Cancelled" ? "bg-charcoal/30" : "bg-gold") : "bg-charcoal/70"}`}>
                      {r.kind === "booking" ? (r.status === "Cancelled" ? "cancelled" : "booked") : "blocked"}
                    </span>
                    <span className="font-semibold text-charcoal">{r.check_in} → {r.check_out}</span>
                    <span className="text-charcoal/55">{r.group_name}{r.unit_label ? ` · ${r.unit_label}` : ""}</span>
                    {r.reference && <span className="text-charcoal/55">{r.reference}{r.agent_name ? ` · ${r.agent_name}` : ""}</span>}
                    {r.note && <span className="italic text-charcoal/45">{r.note}</span>}
                    <span className="flex-1" />
                    {r.kind !== "booking" && (
                      <button onClick={() => doUnblock(r.reservation_id)}
                        className="flex items-center gap-1 text-xs font-bold text-red-600 hover:underline">
                        <Trash2 className="h-3.5 w-3.5" /> Unblock
                      </button>
                    )}
                    {r.kind === "booking" && r.status === "Confirmed" && (
                      <button onClick={() => doCancel(r.booking_id, r.reference)}
                        className="flex items-center gap-1 text-xs font-bold text-red-600 hover:underline">
                        <XCircle className="h-3.5 w-3.5" /> Cancel booking
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {!sel && (
        <p className="mt-8 text-center text-charcoal/50">
          Upar se property select karein — uska poora calendar yahan khulega.
        </p>
      )}
    </div>
  );
}
