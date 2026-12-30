import { BedIcon } from "./PropertyIcons.jsx";
import DelegationIcon from "./DelegationIcon.jsx";
import { useState, useEffect } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Heart,
  Home as HomeIcon,
  Building2,
  CalendarCheck,
  FileText,
  CalendarDays,
  BarChart3,
  Menu,
  X,
  User,
  LogIn,
  LogOut,
  UserPlus,
  UserCog,
  ShieldCheck,
  MessageSquare,
  LayoutDashboard, Inbox, ConciergeBell, CalendarHeart, BookOpen, Mail } from "lucide-react";
import Logo from "./Logo.jsx";
import { useSaved } from "../context/SavedContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import NavbarBasket from "./NavbarBasket.jsx";
import NotificationsBell from "./NotificationsBell.jsx";
import InboxButton from "./InboxButton.jsx";
import NavbarSearch from "./NavbarSearch.jsx";
import { useFullAccess } from "./AgentLock.jsx";

function MenuLink({ to, icon: Icon, children }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 px-4 py-2.5 text-sm text-charcoal/80 transition hover:bg-cloud hover:text-gold"
    >
      <Icon className="h-4 w-4 text-gold" />
      {children}
    </Link>
  );
}

const agentNavLinks = [
  { to: "/", label: "Home", end: true, icon: HomeIcon },
  { to: "/listings", label: "Properties", icon: Building2 },
  { to: "/concierge", label: "Concierge", icon: ConciergeBell, wide: true },
  { to: "/events", label: "Events", icon: CalendarHeart, wide: true },
  { to: "/agent/delegations", label: "Delegations", icon: DelegationIcon },
  { to: "/agent/bookings", label: "Bookings", icon: CalendarCheck },
  { to: "/agent/quotations", label: "Quotations", icon: FileText },
];

const adminNavLinks = [
  { to: "/", label: "Home", end: true, icon: HomeIcon },
  { to: "/listings", label: "Properties", icon: Building2 },
  { to: "/concierge", label: "Concierge", icon: ConciergeBell, wide: true },
  { to: "/events", label: "Events", icon: CalendarHeart, wide: true },
  { to: "/admin/delegations", label: "Delegations", icon: DelegationIcon },
  { to: "/admin/bookings", label: "Bookings", icon: CalendarCheck },
  { to: "/admin/report", label: "Report", icon: BarChart3, mid: true },
];

// v35 service pages, in the account menu and in the phone menu
const serviceLinks = [
  { to: "/accommodations", label: "Accommodations", icon: BedIcon },
  { to: "/concierge", label: "VIP Concierge", icon: ConciergeBell },
  { to: "/events", label: "Events", icon: CalendarHeart },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/guides", label: "Guides", icon: BookOpen },
  { to: "/contact", label: "Contact", icon: Mail },
];

// Public navbar — same style and tone as the agent/admin bars
const navLinks = [
  { to: "/", label: "Home", end: true, icon: HomeIcon },
  { to: "/listings", label: "Properties", icon: Building2 },
  { to: "/wishlist", label: "Wishlist", icon: Heart },
  { to: "/about", label: "About Us", icon: User },
  { to: "/contact", label: "Contact", icon: MessageSquare },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);

  // Lock background scrolling while the mobile menu is open
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);
  const [acctOpen, setAcctOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { count } = useSaved();
  const { user, role, signOut } = useAuth();
  const full = useFullAccess();
  // One identity: public visitors see the SAME navbar as agents.
  // Protected links (Delegations/Bookings/Quotations) simply lead to the
  // agent login for visitors who aren't signed in yet.
  const links =
    !user ? [] // private site: visitors see no menu, only Sign In
    : role === "admin" ? adminNavLinks
    : role === "vendor" ? [{ to: "/vendor", label: "My Properties", icon: Building2 }]
    : agentNavLinks;
  const location = useLocation();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    setAcctOpen(false);
    navigate("/");
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setOpen(false);
    setAcctOpen(false);
  }, [location.pathname, location.search]);

  return (
    <>
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b border-[#e0dbd0] bg-cloud transition-all duration-300 md:left-[14px] md:right-[14px] md:top-[12px] md:rounded-full md:border md:border-white/70 md:bg-white ${
        scrolled
          ? "md:shadow-[0_14px_40px_rgba(26,26,26,0.16)]"
          : "md:shadow-[0_8px_26px_rgba(26,26,26,0.11)]"
      }`}
    >
      <nav className="relative flex h-[58px] items-center justify-between pl-[18px] pr-3.5 md:h-[68px] md:pl-[22px] md:pr-3.5">
        <Logo />

        <ul className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-4 lg:flex xl:gap-6 min-[1440px]:static min-[1440px]:mx-auto min-[1440px]:translate-x-0 min-[1440px]:gap-5">
          {links.map((link) => (
            <li key={link.label} className={link.wide ? "hidden min-[1440px]:block" : link.mid ? "hidden min-[1180px]:block" : ""}>
              <NavLink
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `relative pb-1 text-xs font-semibold uppercase tracking-[0.05em] transition-colors duration-200 ${
                    isActive
                      ? "text-charcoal after:absolute after:-bottom-0.5 after:left-0 after:h-[2px] after:w-full after:rounded-full after:bg-gold"
                      : "text-charcoal/70 hover:text-gold"
                  }`
                }
              >
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  {link.icon && <link.icon className={`text-gold ${link.icon === DelegationIcon ? "h-5 w-5" : "h-4 w-4"}`} />}
                  {link.label}
                </span>
              </NavLink>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Quick property search — signed-in users, desktop + mobile */}
          {user && <NavbarSearch />}
          {(role === "agent" || role === "admin") && <InboxButton className="flex border-transparent lg:border-charcoal/10" />}
          <span className="hidden lg:block"><NavbarBasket /></span>
          <Link
            to="/wishlist"
            className={`relative hidden h-11 w-11 items-center justify-center rounded-full border border-charcoal/10 text-charcoal transition hover:border-gold hover:text-gold ${user ? "lg:flex" : ""}`}
            aria-label="Wishlist"
          >
            <Heart className="h-5 w-5" />
            {count > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-gold px-1 text-[10px] font-semibold text-white">
                {count}
              </span>
            )}
          </Link>

          {/* Account / Sign in — desktop only (mobile has the bottom tab) */}
          <div className="relative hidden lg:block">
            <button
              onClick={() => setAcctOpen((v) => !v)}
              className="flex h-11 items-center gap-2 rounded-full border border-[#e0dbd0] px-5 text-charcoal transition hover:bg-mist"
              aria-label="Account"
            >
              <User className="h-5 w-5" />
              <span className="hidden text-sm font-semibold sm:inline">
                {user ? "Account" : "Sign In"}
              </span>
            </button>
            {acctOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setAcctOpen(false)}
                />
                <div className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-charcoal/[0.06] bg-white py-1.5 shadow-lift">
                  {user ? (
                    <>
                      {role === "customer" && (
                        <>
                          <MenuLink to="/account" icon={UserCog}>My Account</MenuLink>
                          <MenuLink to="/account/wishlist" icon={Heart}>Wishlist</MenuLink>
                          <MenuLink to="/account/messages" icon={MessageSquare}>Messages</MenuLink>
                        </>
                      )}
                      {role === "agent" && (
                        <>
                          <MenuLink to="/agent" icon={LayoutDashboard}>Agent Dashboard</MenuLink>
                          <MenuLink to="/inbox" icon={Inbox}>Inbox</MenuLink>
                          <MenuLink to="/agent/messages" icon={MessageSquare}>Messages</MenuLink>
                          <MenuLink to="/agent/profile" icon={UserCog}>My Profile</MenuLink>
                        </>
                      )}
                      {role === "admin" && (
                        <><MenuLink to="/admin" icon={LayoutDashboard}>Admin Dashboard</MenuLink><MenuLink to="/inbox" icon={Inbox}>Inbox</MenuLink></>
                      )}
                      {role === "vendor" && (
                        <MenuLink to="/vendor" icon={LayoutDashboard}>Vendor Portal</MenuLink>
                      )}
                      {role !== "vendor" && (
                        <div className="my-1.5 border-y border-charcoal/[0.06] py-1.5">
                          {serviceLinks.map((l) => <MenuLink key={l.to} to={l.to} icon={l.icon}>{l.label}</MenuLink>)}
                        </div>
                      )}
                      <button
                        onClick={handleSignOut}
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-sm text-charcoal/80 transition hover:bg-cloud hover:text-red-600"
                      >
                        <LogOut className="h-4 w-4" />
                        Sign Out
                      </button>
                    </>
                  ) : (
                    <>
                      <MenuLink to="/agent/login" icon={LogIn}>Agent Sign In</MenuLink>
                      <MenuLink to="/vendor/login" icon={Building2}>Vendor Portal</MenuLink>
                      <MenuLink to="/admin/login" icon={ShieldCheck}>Admin</MenuLink>
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          <button
            className="flex h-11 w-11 items-center justify-center rounded-full text-charcoal md:border md:border-[#e0dbd0] lg:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label="Toggle menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {/* Mobile menu — floating rounded panel under the capsule */}
      {open && (
        <div className="absolute inset-x-0 top-full mt-2 max-h-[70vh] overflow-y-auto rounded-3xl border border-gold/20 bg-white shadow-[0_14px_40px_rgba(0,0,0,0.16)] lg:hidden">
          <ul className="flex flex-col px-4 py-4">
            {/* Wishlist + Notifications live in this menu on mobile (signed-in only) */}
            <li className={`mb-1 flex items-center justify-between border-b border-charcoal/[0.06] pb-3 ${user ? "" : "hidden"}`}>
              <Link
                to="/wishlist"
                className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm font-semibold uppercase tracking-wider text-charcoal/80 transition hover:bg-cloud hover:text-gold"
              >
                <Heart className="h-4 w-4 text-gold" />
                Wishlist
                {count > 0 && (
                  <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-gold px-1 text-[10px] font-semibold text-white">
                    {count}
                  </span>
                )}
              </Link>
              {user && <NotificationsBell />}
            </li>
            {[...links.filter((l) => !l.wide), ...(user && role !== "vendor" ? serviceLinks : [])].map((link) => (
              <li key={link.label}>
                <Link
                  to={link.to}
                  className="flex items-center gap-2.5 rounded-lg px-2 py-3 text-sm font-semibold uppercase tracking-wider text-charcoal/80 transition hover:bg-cloud hover:text-gold"
                >
                  {link.icon && <link.icon className={`text-gold ${link.icon === DelegationIcon ? "h-5 w-5" : "h-4 w-4"}`} />}
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="mt-2 border-t border-charcoal/[0.06] pt-3">
              {(() => {
                const cls =
                  "block rounded-lg px-2 py-3 text-base font-medium text-charcoal/80 transition hover:bg-cloud hover:text-gold";
                if (user && role === "customer")
                  return (
                    <>
                      <Link to="/account" className={cls}>My Account</Link>
                      <Link to="/account/wishlist" className={cls}>Wishlist</Link>
                      <Link to="/account/messages" className={cls}>Messages</Link>
                      <button onClick={handleSignOut} className={`${cls} w-full text-left hover:text-red-600`}>Sign Out</button>
                    </>
                  );
                if (user && role === "agent")
                  return (
                    <>
                      <Link to="/agent" className={cls}>Agent Dashboard</Link>
                      <Link to="/inbox" className={cls}>Inbox</Link>
                      <Link to="/agent/messages" className={cls}>Messages</Link>
                      <Link to="/agent/profile" className={cls}>My Profile</Link>
                      <button onClick={handleSignOut} className={`${cls} w-full text-left hover:text-red-600`}>Sign Out</button>
                    </>
                  );
                if (user && role === "vendor")
                  return (
                    <>
                      <Link to="/vendor" className={cls}>Vendor Portal</Link>
                      <button onClick={handleSignOut} className={`${cls} w-full text-left hover:text-red-600`}>Sign Out</button>
                    </>
                  );
                if (user && role === "admin")
                  return (
                    <>
                      <Link to="/admin" className={cls}>Admin Dashboard</Link>
                      <Link to="/inbox" className={cls}>Inbox</Link>
                      <button onClick={handleSignOut} className={`${cls} w-full text-left hover:text-red-600`}>Sign Out</button>
                    </>
                  );
                return (
                  <>
                    <Link to="/agent/login" className={cls}>Agent Sign In</Link>
                    <Link to="/vendor/login" className={cls}>Vendor Portal</Link>
                    <Link to="/admin/login" className={cls}>Admin</Link>
                  </>
                );
              })()}
            </li>
          </ul>
        </div>
      )}
    </header>
    {/* Spacer so the floating navbar never covers page content */}
    <div className="h-[66px] md:h-[92px]" />
    </>
  );
}
