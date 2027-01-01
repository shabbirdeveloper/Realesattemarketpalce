import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { listSources } from "../services/propertySources.js";

/* One read for the form, the table and the search. Only the admin asks; nobody else ever loads it. */
let rows, owner = "", busy = null;
const tell = new Set();
const set = (r) => { rows = r; tell.forEach((f) => f(r)); };
export function reloadSources() {
  busy = busy || listSources().then(set, () => set(undefined)).finally(() => { busy = null; });
  return busy;
}
/** undefined: loading · null: fix36 has not been run · Map: property id → { referenceLink, companyName, ownerName } */
export function usePropertySources() {
  const { role, user } = useAuth(), me = role === "admin" ? user?.id || "admin" : "", [map, setMap] = useState(me && me === owner ? rows : undefined);
  useEffect(() => {
    if (me !== owner) { owner = me; rows = undefined; setMap(undefined); } // signed out or another person: forget everything
    if (!me) return undefined;
    tell.add(setMap);
    if (rows !== undefined) setMap(rows); else reloadSources();
    return () => { tell.delete(setMap); };
  }, [me]);
  return me ? map : undefined;
}
