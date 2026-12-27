import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { X } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { aiState } from "../../services/ai.js";
import AiMark from "./AiMark.jsx";
import { pageOf } from "./suggest.js";
import "../../styles/ai.css";

const ChatPanel = lazy(() => import("./ChatPanel.jsx"));
const seenKey = (u) => `rb_ai_seen_${u || "guest"}`;
const readSeen = (u) => { try { return JSON.parse(localStorage.getItem(seenKey(u)) || "[]"); } catch { return []; } };

/** Is a button or a form field under the round button? Then it steps aside to the edge of the screen. */
function useStepAside(ref, on, path) {
  const [aside, setAside] = useState(false);
  useEffect(() => {
    if (!on) { setAside(false); return undefined; }
    let t;
    const look = () => {
      const b = ref.current; if (!b) return;
      const w = b.offsetWidth, bottom = b.getBoundingClientRect().bottom, x0 = parseFloat(getComputedStyle(b).getPropertyValue("--x")) || 24, y = bottom - w / 2, r = w / 2 + 8, x = x0 + w / 2;
      const hit = [[0, 0], [r, 0], [-r, 0], [0, -r], [0, r], [r * 0.7, -r * 0.7], [r * 0.7, r * 0.7], [r * 0.45, 0]].some(([dx, dy]) => document.elementsFromPoint(x + dx, y + dy).some((e) => !b.contains(e) && e.closest("button, input, select, textarea, label, [role=button]")));
      setAside(hit);
    };
    const soon = () => { clearTimeout(t); t = setTimeout(look, 180); };
    soon(); const first = setTimeout(look, 1200);
    window.addEventListener("scroll", soon, { passive: true }); window.addEventListener("resize", soon);
    return () => { clearTimeout(t); clearTimeout(first); window.removeEventListener("scroll", soon); window.removeEventListener("resize", soon); };
  }, [ref, on, path]);
  return aside;
}

/** The round button at the bottom left and its panel. Shown only when the AI Center allows it for this person. */
export default function Assistant() {
  const { user, loading } = useAuth(), { pathname } = useLocation(), uid = user?.id || "";
  const btn = useRef(null), [state, setState] = useState(null), [open, setOpen] = useState(false), [mounted, setMounted] = useState(false), [seen, setSeen] = useState([]);
  const load = useCallback(() => (uid ? aiState().then(setState).catch(() => setState(null)) : Promise.resolve()), [uid]);
  useEffect(() => {
    setState(null); setOpen(false); setMounted(false); setSeen(readSeen(uid));
    if (!uid) return undefined;
    load(); const t = setInterval(() => { if (!document.hidden) load(); }, 300000);
    return () => clearInterval(t);
  }, [uid, load]);
  const alerts = state?.alerts || [], fresh = alerts.filter((a) => !seen.includes(a.id)).length;
  useEffect(() => {
    if (!open || !alerts.length) return;
    const ids = alerts.map((a) => a.id); setSeen(ids);
    try { localStorage.setItem(seenKey(uid), JSON.stringify(ids)); } catch { /* full */ }
  }, [open, alerts.length, uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = !(loading || (uid && !state?.on)), aside = useStepAside(btn, shown && !open, pathname);
  if (!shown) return null;
  const side = (/^\/(admin|account)(\/|$)/.test(pathname) && !/login/.test(pathname)) || (pathname.startsWith("/agent") && !/^\/agent\/(delegations|bookings|quotations|login|signup)/.test(pathname));
  const place = `${side ? "aiside" : ""} ${uid ? "aitabs" : ""} ${pathname.startsWith("/property/") && uid ? "aibar" : ""} ${/^\/agent\/delegations\/./.test(pathname) ? "aifoot" : ""}`;
  return (
    <>
      <button ref={btn} type="button" className={`aifab ${place} ${aside ? "aituck" : ""}`} aria-expanded={open} aria-label={`Ask Swiss Property AI${fresh ? `, ${fresh} new` : ""}`} onClick={() => { setMounted(true); setOpen(!open); }}>
        {open ? <X className="h-6 w-6" /> : <AiMark size={28} />}
        {!open && fresh > 0 && <span className="aidot">{fresh > 9 ? "9+" : fresh}</span>}
        <span className="aitip" aria-hidden="true">Ask Swiss Property AI</span>
      </button>
      {mounted && (
        <Suspense fallback={null}>
          <ChatPanel key={uid || "guest"} open={open} place={place} uid={uid} state={state} page={pageOf(pathname)} onHide={() => setOpen(false)} onChange={load} />
        </Suspense>
      )}
    </>
  );
}
