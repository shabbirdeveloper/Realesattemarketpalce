import { useEffect, useState } from "react";

/* How the head of the property cards is laid out: 1 side by side, 2 one line, 3 columns. Remembered in this browser. */
const KEY = "rb_card_look";
const read = () => { try { const v = localStorage.getItem(KEY); return ["1", "2", "3"].includes(v) ? v : "1"; } catch { return "1"; } };
if (typeof document !== "undefined") document.documentElement.dataset.cl = read();
export function useCardLook() {
  const [look, setLook] = useState(read);
  useEffect(() => { document.documentElement.dataset.cl = look; try { localStorage.setItem(KEY, look); } catch { /* storage blocked */ } }, [look]);
  return [look, setLook];
}
