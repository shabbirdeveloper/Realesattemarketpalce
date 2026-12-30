import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { listAllBookings } from "../services/bookings.js";
import { isHeld, stateOf } from "../utils/bookings.js";

/* The bookings of the signed-in agent, read once and shared by every card and page. */
let rows = null, owner = "", busy = null;
const tell = new Set();
const set = (r) => { rows = r; tell.forEach((f) => f(r)); };
export function reloadMyBookings(agentId = owner) {
  if (!agentId) return Promise.resolve();
  busy = busy || listAllBookings({ agentId }).then(set, () => set(rows || [])).finally(() => { busy = null; });
  return busy;
}
export function useMyBookings() {
  const { role, agent } = useAuth(), id = role === "agent" ? agent?.id || "" : "", [list, setList] = useState(rows);
  useEffect(() => {
    if (id !== owner) { owner = id; rows = null; setList(null); }
    if (!id) return undefined;
    tell.add(setList);
    if (rows) setList(rows); else reloadMyBookings(id);
    return () => { tell.delete(setList); };
  }, [id]);
  return list || [];
}
/** The booking that reserves this property for the signed-in agent, or null. */
export const holdFor = (list, propertyId) => list.find((r) => r.property_id === propertyId && isHeld(stateOf(r))) || null;
