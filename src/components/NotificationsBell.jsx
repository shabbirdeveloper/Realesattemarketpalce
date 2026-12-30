import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Bell } from "lucide-react";
import { readOne, watchNotifications } from "../services/notifications.js";

/** In-app notification bell for Agent and Admin portals. All bells and the inbox share one list. */
export default function NotificationsBell() {
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    const stop = watchNotifications(setRows);
    const close = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => { stop(); document.removeEventListener("mousedown", close); };
  }, []);

  const unread = rows.filter((n) => !n.read_at).length;

  const openOne = (n) => { setOpen(false); if (!n.read_at) readOne(n.id); };

  return (
    <div ref={boxRef} className="relative">
      <button onClick={() => setOpen((v) => !v)}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl text-charcoal/60 transition hover:bg-cloud hover:text-gold">
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-charcoal/[0.08] bg-white shadow-lift">
          <div className="border-b border-charcoal/[0.06] px-4 py-3 text-sm font-bold text-charcoal">Notifications</div>
          <div className="max-h-96 divide-y divide-charcoal/[0.04] overflow-y-auto">
            {rows.length === 0 && <p className="p-6 text-center text-sm text-charcoal/45">Nothing yet.</p>}
            {rows.slice(0, 30).map((n) => (
              <Link key={n.id} to={n.link || "#"} onClick={() => openOne(n)}
                className={`block px-4 py-3 text-sm hover:bg-cloud ${n.read_at ? "opacity-60" : ""}`}>
                <p className="font-semibold text-charcoal">{n.title}</p>
                {n.body && <p className="text-xs text-charcoal/55">{n.body}</p>}
                <p className="mt-0.5 text-[10px] text-charcoal/35">
                  {new Date(n.created_at).toLocaleString("en-GB")}
                </p>
              </Link>
            ))}
          </div>
          <Link to="/inbox" onClick={() => setOpen(false)} className="block border-t border-charcoal/[0.06] px-4 py-3 text-center text-sm font-bold text-[#765920] hover:bg-cloud">Open the inbox</Link>
        </div>
      )}
    </div>
  );
}
