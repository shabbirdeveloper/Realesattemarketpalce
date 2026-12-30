import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell } from "lucide-react";
import { watchNotifications } from "../services/notifications.js";

export function useNotifications() { const [rows, setRows] = useState([]); useEffect(() => watchNotifications(setRows), []); return rows; }

/** The bell in the header (design 40): opens the inbox, the number says how many are new. */
export default function InboxButton({ className = "" }) {
  const n = useNotifications().filter((x) => !x.read_at).length;
  return (
    <Link to="/inbox" aria-label={n ? `Inbox, ${n} new` : "Inbox"} className={`relative h-11 w-11 items-center justify-center rounded-full border border-charcoal/10 text-charcoal transition hover:border-gold hover:text-gold ${className}`}>
      <Bell className="h-5 w-5" />
      {n > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#a33a2a] px-1 text-[10px] font-bold text-white">{n > 99 ? "99+" : n}</span>}
    </Link>
  );
}
