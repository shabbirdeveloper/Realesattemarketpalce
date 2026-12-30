import DelegationIcon from "./DelegationIcon.jsx";
import { createPortal } from "react-dom";
import { NavLink } from "react-router-dom";
import {
  Home, Building2, Heart, UserRound, CalendarCheck, FileText, Inbox,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useNotifications } from "./InboxButton.jsx";

/**
 * Mobile bottom navigation (Booking.com style) — phone only.
 * Tabs adapt to the signed-in role.
 */
export default function MobileTabBar() {
  const { user, role } = useAuth();
  const fresh = useNotifications().some((n) => !n.read_at) && (role === "agent" || role === "admin");

  let tabs;
  if (role === "admin") {
    tabs = [
      { to: "/", label: "Home", icon: Home, end: true },
      { to: "/admin/delegations", label: "Delegations", icon: DelegationIcon },
      { to: "/admin/bookings", label: "Bookings", icon: CalendarCheck },
      { to: "/admin/proposals", label: "Proposals", icon: Inbox },
      { to: "/admin", label: "My Account", icon: UserRound, end: true },
    ];
  } else if (user && role === "vendor") {
    tabs = [
      { to: "/vendor", label: "My Properties", icon: Building2, end: true },
      { to: "/wishlist", label: "Saved", icon: Heart },
    ];
  } else if (user && role === "agent") {
    tabs = [
      { to: "/", label: "Home", icon: Home, end: true },
      { to: "/agent/delegations", label: "Delegations", icon: DelegationIcon },
      { to: "/agent/bookings", label: "Bookings", icon: CalendarCheck },
      { to: "/agent/quotations", label: "Quotations", icon: FileText },
      { to: "/agent", label: "My Account", icon: UserRound, end: true },
    ];
  } else {
    tabs = [
      { to: "/", label: "Home", icon: Home, end: true },
      { to: "/listings", label: "Listings", icon: Building2 },
      { to: "/wishlist", label: "Saved", icon: Heart },
      { to: user ? "/account" : "/agent/login", label: "My Account", icon: UserRound },
    ];
  }

  // Private site: visitors get no bottom tabs (only the Sign In in the header menu)
  if (!user) return null;

  // Rendered into <body> so no parent transform/overflow can ever
  // detach it from the viewport — it stays pinned while scrolling.
  const bar = (
      <nav
        className="fixed inset-x-0 bottom-0 z-[60] border-t border-charcoal/10 bg-white/95 backdrop-blur lg:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div
          className="grid"
          style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
        >
          {tabs.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to + label}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-0.5 py-2 text-[10px] font-bold transition ${
                  isActive ? "text-gold" : "text-charcoal/50"
                }`
              }
            >
              <span className="relative"><Icon className={Icon === DelegationIcon ? "-my-0.5 h-6 w-6" : "h-5 w-5"} />{fresh && Icon === UserRound && <i className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#a33a2a]" title="New messages in your inbox" />}</span>
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
  );

  return (
    <>
      {/* spacer so content never hides behind the bar */}
      <div className="h-16 lg:hidden" />
      {createPortal(bar, document.body)}
    </>
  );
}
