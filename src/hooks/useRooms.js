import { useEffect, useState } from "react";
import { getRooms } from "../services/properties.js";

/** Floor and en-suite facts for a few properties by id; {} while loading or when nothing is entered. */
export function useRooms(ids) {
  const [rooms, setRooms] = useState({}), key = [...new Set((ids || []).filter(Boolean))].sort().join();
  useEffect(() => {
    if (!key) return undefined;
    let on = true; getRooms(key.split(",")).then((m) => on && setRooms(m)).catch(() => {});
    return () => { on = false; };
  }, [key]);
  return rooms;
}
