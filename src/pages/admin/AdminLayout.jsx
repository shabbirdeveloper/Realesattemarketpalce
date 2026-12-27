import DelegationIcon from "../../components/DelegationIcon.jsx";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  ListChecks,
  PlusCircle,
  Users,
  Inbox,
  MessageSquare,
  Mail,
  ExternalLink,
  LogOut,
  Tag,
  CalendarCheck,
  Hotel,
  CalendarDays,
  CalendarClock,
  BrainCircuit,
  BarChart3,
  Flag,
} from "lucide-react";
import Logo from "../../components/Logo.jsx";
import NotificationsBell from "../../components/NotificationsBell.jsx";
import { useAuth } from "../../context/AuthContext.jsx";

const links = [
  { to: "/admin", label: "Properties", icon: LayoutDashboard, end: true },
  { to: "/admin/statuses", label: "Statuses", icon: ListChecks },
  { to: "/admin/new", label: "Add Property", icon: PlusCircle },
  { to: "/admin/agents", label: "Agents", icon: Users },
  { to: "/admin/requests", label: "Requests", icon: Inbox },
  { to: "/admin/delegations", label: "Delegations", icon: DelegationIcon },
  { to: "/admin/price-requests", label: "Price Requests", icon: Tag },
  { to: "/admin/proposals", label: "Proposals", icon: Inbox },
  { to: "/admin/booking-requests", label: "Booking Requests", icon: CalendarClock },
  { to: "/admin/bookings", label: "Bookings", icon: CalendarCheck },
  { to: "/admin/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/admin/report", label: "Report", icon: BarChart3 },
  { to: "/admin/property-reports", label: "Property Reports", icon: Flag },
  { to: "/admin/booking-setup", label: "Booking Setup", icon: Hotel },
  { to: "/admin/inbox", label: "Messages", icon: MessageSquare },
  { to: "/admin/messages", label: "Enquiries", icon: Mail },
  { to: "/admin/ai", label: "AI Center", icon: BrainCircuit },
];

export default function AdminLayout() {
  const { signOut, user } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/admin/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-cloud lg:flex-row">
      {/* Sidebar */}
      <aside className="flex shrink-0 flex-col border-b border-charcoal/[0.06] bg-white lg:w-64 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between border-b border-charcoal/[0.06] px-4 py-2">
          <span className="rounded-full bg-gold/10 px-2.5 py-0.5 text-[11px] font-semibold text-gold">
            Admin
          </span>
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
              <Icon className={Icon === DelegationIcon ? "-mx-0.5 h-5 w-5" : "h-4 w-4"} />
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

      {/* Content */}
      <main className="min-w-0 flex-1 p-5 pb-28 sm:p-8 sm:pb-28">
        {user?.email && (
          <p className="mb-6 text-sm text-charcoal/50">
            Signed in as <span className="font-medium text-charcoal">{user.email}</span>
          </p>
        )}
        <Outlet />
      </main>
    </div>
  );
}
