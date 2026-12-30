import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

/** Dark footer (v35). Links only for signed-in users: the site is private. */
export default function SiteFooter() {
  const { user, role } = useAuth();
  const links = !user || role === "vendor" ? [] : [
    ["/accommodations", "Accommodations"], ["/concierge", "VIP Concierge"], ["/events", "Events"], ["/calendar", "Calendar"], ["/guides", "Guides"], ["/contact", "Contact"],
    ...(role === "admin" ? [["/admin/delegations", "Delegations"], ["/admin/bookings", "Bookings"], ["/admin/proposals", "Proposals"]]
      : role === "agent" ? [["/agent/delegations", "Delegations"], ["/inbox", "Inbox"], ["/agent/bookings", "Bookings"], ["/agent/quotations", "Quotations"]] : []),
    ["/wishlist", "Wishlist"],
  ];
  return (
    <footer className="bg-charcoal text-white">
      <div className="mx-auto w-full max-w-[1288px] px-5 py-8 md:px-6 md:py-11">
        {user && (
          <>
            <p className="font-heading text-xl font-bold">Re<span className="text-gold">book</span></p>
            <p className="mt-2 text-sm text-white/70">Homes, apartments, chalets and stays across Switzerland.</p>
            <nav aria-label="Footer" className="mb-7 mt-5 grid grid-cols-2 gap-x-7 sm:flex sm:flex-wrap">
              {links.map(([to, t]) => <Link key={to} to={to} className="flex min-h-[44px] items-center text-[15px] font-semibold hover:text-gold">{t}</Link>)}
            </nav>
          </>
        )}
        <p className={`text-xs text-white/60 ${user ? "" : "text-center"}`}>© {new Date().getFullYear()} Rebook. All rights reserved.</p>
      </div>
    </footer>
  );
}
