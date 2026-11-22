import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import {
  ShieldAlert,
  LayoutDashboard,
  PlusCircle,
  Inbox,
  MessageSquare,
  UserCog,
  ExternalLink,
  LogOut,
  Briefcase,
  CalendarCheck,
  FileText,
  Tag,
} from "lucide-react";
import Logo from "../../components/Logo.jsx";
import NotificationsBell from "../../components/NotificationsBell.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { logLogin } from "../../services/booking.js";

const links = [
  { to: "/agent", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/agent/listings", label: "My Listings", icon: PlusCircle },
  { to: "/agent/new", label: "Add Listing", icon: PlusCircle },
  { to: "/agent/delegations", label: "Delegations", icon: Briefcase },
  { to: "/agent/bookings", label: "Bookings", icon: CalendarCheck },
  { to: "/agent/quotations", label: "Quotations", icon: FileText },
  { to: "/agent/price-requests", label: "Price Requests", icon: Tag },
  { to: "/agent/requests", label: "Requests", icon: Inbox },
  { to: "/agent/messages", label: "Messages", icon: MessageSquare },
  { to: "/agent/profile", label: "My Profile", icon: UserCog },
];

export default function AgentLayout() {
  const { signOut, user, agent } = useAuth();
  const navigate = useNavigate();
  const [secAlert, setSecAlert] = useState(
    sessionStorage.getItem("sp_sec_alert") === "1"
  );

  // Login security: record IP/device once per browser session.
  useEffect(() => {
    if (!user || sessionStorage.getItem("sp_login_logged")) return;
    sessionStorage.setItem("sp_login_logged", "1");
    logLogin()
      .then((r) => {
        if (r?.new_ip || r?.concurrent) {
          sessionStorage.setItem("sp_sec_alert", "1");
          setSecAlert(true);
        }
      })
      .catch(() => {});
  }, [user]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/agent/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-cloud lg:flex-row">
      <aside className="flex shrink-0 flex-col border-b border-charcoal/[0.06] bg-white lg:w-64 lg:border-b-0 lg:border-r">
        <div className="flex items-start justify-between border-b border-charcoal/[0.06] p-5">
          <div>
            <Logo />
            <span className="mt-2 inline-block rounded-full bg-gold/10 px-2.5 py-0.5 text-[11px] font-semibold text-gold">
              Agent Portal
            </span>
          </div>
          <NotificationsBell />
        </div>
        <nav className="flex flex-1 flex-row gap-1 overflow-x-auto p-3 lg:flex-col">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 whitespace-nowrap rounded-xl px-4 py-3 text-sm font-medium transition ${
                  isActive
                    ? "bg-charcoal text-white"
                    : "text-charcoal/70 hover:bg-cloud hover:text-gold"
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-1 border-t border-charcoal/[0.06] p-3">
          <a
            href="/"
            className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-charcoal/70 transition hover:text-gold"
          >
            <ExternalLink className="h-4 w-4" />
            View Website
          </a>
          <button
            onClick={handleSignOut}
            className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-charcoal/70 transition hover:text-red-600"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 p-5 sm:p-8">
        {secAlert && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="text-sm text-amber-900">
              <p className="font-bold">Login from a new device/IP detected.</p>
              <p className="mt-0.5">
                If this was you, no action is needed. Remember: your login is
                strictly personal — sharing it with anyone else may lead to your
                account being suspended by the admin.
              </p>
            </div>
            <button
              onClick={() => { sessionStorage.removeItem("sp_sec_alert"); setSecAlert(false); }}
              className="ml-auto text-xs font-bold text-amber-700 hover:underline">
              OK
            </button>
          </div>
        )}
        {(agent?.name || user?.email) && (
          <p className="mb-6 text-sm text-charcoal/50">
            Signed in as{" "}
            <span className="font-medium text-charcoal">
              {agent?.name || user?.email}
            </span>
          </p>
        )}
        <Outlet />
      </main>
    </div>
  );
}
