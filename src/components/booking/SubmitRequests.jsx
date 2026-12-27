import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { myRequests, submitRequest, wakeWorker } from "../../services/bookingRequests.js";
import { OPEN, notSetUp, requestError } from "../../utils/requests.js";
import { GOLD, LINE, StatusPill, day } from "./parts.jsx";

/** In an approved proposal: ask for each property. Nothing is reserved until an offer is accepted. */
export default function SubmitRequests({ delegationId, items }) {
  const [rows, setRows] = useState([]), [off, setOff] = useState(false), [busy, setBusy] = useState(false), [errs, setErrs] = useState({});
  const load = useCallback(() => myRequests({ delegationId }).then(setRows).catch((e) => { if (notSetUp(e)) setOff(true); }), [delegationId]);
  useEffect(() => { load(); }, [load]);
  if (off) return <p className="mt-4 text-sm text-charcoal/60">Booking requests are not switched on yet. Please contact Rebook.</p>;

  const of = (it) => rows.find((r) => r.property_id === it.property_id && r.check_in === it.check_in && r.check_out === it.check_out);
  const free = (it) => { const r = of(it); return !r || !(OPEN.includes(r.status) || r.status === "accepted"); };
  const send = async (list) => {
    setBusy(true); const bad = {}; let ok = 0;
    for (const it of list) {
      try { await submitRequest({ propertyId: it.property_id, checkIn: it.check_in, checkOut: it.check_out, guests: it.guests, delegationId }); ok++; }
      catch (e) { bad[it.id] = requestError(e); }
    }
    setErrs(bad); if (ok) wakeWorker(); await load(); setBusy(false);
  };
  const todo = items.filter(free);
  return (
    <div className="mt-5 rounded-[20px] border border-[#e0dbd0] bg-[#fcfbf7] p-4">
      <h3 className="text-lg font-bold text-charcoal">Booking requests</h3>
      <p className="mt-0.5 text-sm text-charcoal/65">The proposal is approved. Nothing is booked yet: send a request and we ask the owner. You then get an offer to accept.</p>
      <ul className="mt-3 divide-y divide-[#e8e2d4]">
        {items.map((it) => {
          const r = of(it);
          return (
            <li key={it.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5 text-sm">
              <span className="min-w-0 flex-1 basis-48"><b>{it.properties?.title}</b><span className="block text-charcoal/60">{day(it.check_in)} to {day(it.check_out)}</span></span>
              {r && <StatusPill status={r.status} />}
              {free(it) && <button type="button" disabled={busy} className={LINE} onClick={() => send([it])}>{r ? "Ask again" : "Send request"}</button>}
              {errs[it.id] && <span role="alert" className="basis-full font-semibold text-red-600">{errs[it.id]}</span>}
            </li>
          );
        })}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {todo.length > 1 && <button type="button" disabled={busy} className={GOLD} onClick={() => send(todo)}>{busy ? "Sending…" : `Send all ${todo.length} requests`}</button>}
        {rows.length > 0 && <Link to="/agent/bookings" className="text-sm font-semibold text-[#765920] underline underline-offset-2">Requests and offers</Link>}
      </div>
    </div>
  );
}
