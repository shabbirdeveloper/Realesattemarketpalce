import { Routes, Route, useLocation, useNavigate, Navigate } from "react-router-dom";
import { useEffect, lazy, Suspense } from "react";
import Navbar from "./components/Navbar.jsx";
import MobileTabBar from "./components/MobileTabBar.jsx";
import SiteFooter from "./components/SiteFooter.jsx";
import { SavedProvider } from "./context/SavedContext.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import { CallProvider } from "./context/CallContext.jsx";
import RequireRole from "./components/admin/RequireRole.jsx";
import { supabase, isSupabaseConfigured } from "./lib/supabase.js";

import HomePage from "./pages/HomePage.jsx";
import ListingsPage from "./pages/ListingsPage.jsx";
import PropertyDetailPage from "./pages/PropertyDetailPage.jsx";
const BookingPage = lazy(() => import("./pages/BookingPage.jsx"));
const InboxPage = lazy(() => import("./pages/InboxPage.jsx"));
const StaysPage = lazy(() => import("./pages/services/StaysPage.jsx"));
const PlannerPage = lazy(() => import("./pages/agent/PlannerPage.jsx"));
const AgentsPage = lazy(() => import("./pages/AgentsPage.jsx"));
const AgentProfilePage = lazy(() => import("./pages/AgentProfilePage.jsx"));
const AboutPage = lazy(() => import("./pages/AboutPage.jsx"));
const ContactPage = lazy(() => import("./pages/ContactPage.jsx"));
const AccommodationsPage = lazy(() => import("./pages/services/AccommodationsPage.jsx"));
const ConciergePage = lazy(() => import("./pages/services/ConciergePage.jsx"));
const EventsPage = lazy(() => import("./pages/services/EventsPage.jsx"));
const CalendarPage = lazy(() => import("./pages/services/CalendarPage.jsx"));
const GuidesPage = lazy(() => import("./pages/services/GuidesPage.jsx"));
const BrochurePage = lazy(() => import("./pages/BrochurePage.jsx"));
const WishlistPage = lazy(() => import("./pages/WishlistPage.jsx"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage.jsx"));

const AdminLayout = lazy(() => import("./pages/admin/AdminLayout.jsx"));
const AdminLogin = lazy(() => import("./pages/admin/AdminLogin.jsx"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard.jsx"));
const AdminPropertyForm = lazy(() => import("./pages/admin/AdminPropertyForm.jsx"));
const AdminAgents = lazy(() => import("./pages/admin/AdminAgents.jsx"));
const AdminAgentForm = lazy(() => import("./pages/admin/AdminAgentForm.jsx"));
const AdminMessages = lazy(() => import("./pages/admin/AdminMessages.jsx"));
const AdminRequests = lazy(() => import("./pages/admin/AdminRequests.jsx"));

const AgentLogin = lazy(() => import("./pages/agent/AgentLogin.jsx"));
const AgentSignup = lazy(() => import("./pages/agent/AgentSignup.jsx"));
const AgentLayout = lazy(() => import("./pages/agent/AgentLayout.jsx"));
const AgentDashboard = lazy(() => import("./pages/agent/AgentDashboard.jsx"));
const AgentPropertyForm = lazy(() => import("./pages/agent/AgentPropertyForm.jsx"));
const AgentProfileEdit = lazy(() => import("./pages/agent/AgentProfileEdit.jsx"));
const AgentRequests = lazy(() => import("./pages/agent/AgentRequests.jsx"));
const AgentMessages = lazy(() => import("./pages/agent/AgentMessages.jsx"));
const AgentHome = lazy(() => import("./pages/agent/AgentHome.jsx"));
const AgentDelegations = lazy(() => import("./pages/agent/AgentDelegations.jsx"));
const AgentDelegationDetail = lazy(() => import("./pages/agent/AgentDelegationDetail.jsx"));
const AgentBookings = lazy(() => import("./pages/agent/AgentBookings.jsx"));
const AgentQuotations = lazy(() => import("./pages/agent/AgentQuotations.jsx"));
const AgentPriceRequests = lazy(() => import("./pages/agent/AgentPriceRequests.jsx"));
const QuotationPage = lazy(() => import("./pages/agent/QuotationPage.jsx"));
const AdminPriceRequests = lazy(() => import("./pages/admin/AdminPriceRequests.jsx"));
const AdminInventory = lazy(() => import("./pages/admin/AdminInventory.jsx"));
const AdminDelegations = lazy(() => import("./pages/admin/AdminDelegations.jsx"));
const ProposalPage = lazy(() => import("./pages/ProposalPage.jsx"));
const ProposalPropertyPage = lazy(() => import("./pages/ProposalPropertyPage.jsx"));
const SharedPropertyPage = lazy(() => import("./pages/SharedPropertyPage.jsx"));
const SharedSelectionPage = lazy(() => import("./pages/SharedSelectionPage.jsx"));
const Assistant = lazy(() => import("./components/ai/Assistant.jsx"));
const AdminAI = lazy(() => import("./pages/admin/AdminAI.jsx"));
const AllocationListPage = lazy(() => import("./pages/AllocationListPage.jsx"));
const AdminCalendar = lazy(() => import("./pages/admin/AdminCalendar.jsx"));
const AdminReport = lazy(() => import("./pages/admin/AdminReport.jsx"));
const AdminBookingRequests = lazy(() => import("./pages/admin/AdminBookingRequests.jsx"));
const AdminProposals = lazy(() => import("./pages/admin/AdminProposals.jsx"));
const DelegationDocsPage = lazy(() => import("./pages/DelegationDocsPage.jsx"));
const AdminPropertyReports = lazy(() => import("./pages/admin/AdminPropertyReports.jsx"));
const AdminStatuses = lazy(() => import("./pages/admin/AdminStatuses.jsx"));

const CustomerLogin = lazy(() => import("./pages/customer/CustomerLogin.jsx"));
const CustomerSignup = lazy(() => import("./pages/customer/CustomerSignup.jsx"));
const CustomerLayout = lazy(() => import("./pages/customer/CustomerLayout.jsx"));
const CustomerProfile = lazy(() => import("./pages/customer/CustomerProfile.jsx"));
const CustomerWishlist = lazy(() => import("./pages/customer/CustomerWishlist.jsx"));
const CustomerMessages = lazy(() => import("./pages/customer/CustomerMessages.jsx"));

const AdminInbox = lazy(() => import("./pages/admin/AdminInbox.jsx"));
const VendorLogin = lazy(() => import("./pages/vendor/VendorLogin.jsx"));
const VendorDashboard = lazy(() => import("./pages/vendor/VendorDashboard.jsx"));

const ForgotPassword = lazy(() => import("./pages/auth/ForgotPassword.jsx"));
const ResetPassword = lazy(() => import("./pages/auth/ResetPassword.jsx"));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);
  return null;
}

// Whenever Supabase detects a password-recovery link (wherever it lands),
// send the user straight to the set-new-password screen.
function RecoveryRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const hash = window.location.hash || "";
    if (hash.includes("type=recovery")) navigate("/reset-password");
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") navigate("/reset-password");
    });
    return () => sub.subscription.unsubscribe();
  }, [navigate]);
  return null;
}

export default function App() {
  const { pathname } = useLocation();
  // Print/share pages carry no site chrome at all.
  const isPrint =
    pathname.startsWith("/proposal") ||
    pathname.startsWith("/quotation") ||
    pathname.startsWith("/p/") ||
    pathname.startsWith("/s/") ||
    pathname.startsWith("/allocation-list") ||
    pathname.startsWith("/brochure") ||
    pathname.startsWith("/delegation-docs");
  // Portal pages (admin / agent workspace / customer account) keep their own
  // sidebars — footer stays off there, but the SAME main navbar shows on top.
  const isPortal =
    pathname.startsWith("/admin") ||
    pathname === "/agent" ||
    (pathname.startsWith("/agent/") &&
      !/^\/agent\/(delegations|bookings|quotations|planner)/.test(pathname)) ||
    pathname === "/account" ||
    pathname.startsWith("/account/") ||
    pathname.startsWith("/customer/");
  const isBare = isPrint;

  return (
    <AuthProvider>
      <ToastProvider>
        <CallProvider>
        <SavedProvider>
          <ScrollToTop />
          <RecoveryRedirect />
        <div className="flex min-h-screen flex-col">
          {!isPrint && <Navbar />}
          <main className="flex-1">
            <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center"><span className="h-8 w-8 animate-spin rounded-full border-2 border-gold border-t-transparent" /></div>}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/listings" element={<ListingsPage />} />
              <Route path="/property/:slug" element={<PropertyDetailPage />} />
              <Route path="/brochure/:slug" element={<BrochurePage />} />
              <Route path="/delegation-docs/:id" element={<DelegationDocsPage />} />
              <Route path="/agents" element={<AgentsPage />} />
              <Route path="/agents/:slug" element={<AgentProfilePage />} />
              <Route path="/wishlist" element={<WishlistPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/accommodations" element={<AccommodationsPage />} />
              <Route path="/accommodations/:town/:size" element={<StaysPage />} />
              <Route path="/concierge" element={<ConciergePage />} />
              <Route path="/events" element={<EventsPage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route path="/guides" element={<GuidesPage />} />

              {/* Password reset (shared) */}
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />

              {/* Customer portal */}
              {/* Private site: no public sign-up — accounts are created by the admin */}
              <Route path="/customer/login" element={<Navigate to="/agent/login" replace />} />
              <Route path="/customer/signup" element={<Navigate to="/agent/login" replace />} />
              <Route
                path="/account"
                element={
                  <RequireRole role="customer">
                    <CustomerLayout />
                  </RequireRole>
                }
              >
                <Route index element={<CustomerProfile />} />
                <Route path="wishlist" element={<CustomerWishlist />} />
                <Route path="messages" element={<CustomerMessages />} />
              </Route>


              {/* Admin portal */}
              <Route path="/admin/login" element={<AdminLogin />} />
              <Route
                path="/admin"
                element={
                  <RequireRole role="admin">
                    <AdminLayout />
                  </RequireRole>
                }
              >
                <Route index element={<AdminDashboard />} />
                <Route path="new" element={<AdminPropertyForm />} />
                <Route path="edit/:slug" element={<AdminPropertyForm />} />
                <Route path="agents" element={<AdminAgents />} />
                <Route path="agents/new" element={<AdminAgentForm />} />
                <Route path="agents/:id/edit" element={<AdminAgentForm />} />
                <Route path="requests" element={<AdminRequests />} />
                <Route path="inbox" element={<AdminInbox />} />
                <Route path="messages" element={<AdminMessages />} />
                <Route path="price-requests" element={<AdminPriceRequests />} />
                <Route path="bookings" element={<AgentBookings admin />} />
                <Route path="booking-setup" element={<AdminInventory />} />
                <Route path="delegations" element={<AdminDelegations />} />
                <Route path="directory" element={<Navigate to="/admin" replace />} />
                <Route path="calendar" element={<AdminCalendar />} />
                <Route path="report" element={<AdminReport />} />
                <Route path="proposals" element={<AdminProposals />} />
                <Route path="booking-requests" element={<AdminBookingRequests />} />
                <Route path="ai" element={<AdminAI />} />
                <Route path="property-reports" element={<AdminPropertyReports />} />
                <Route path="statuses" element={<AdminStatuses />} />
              </Route>

              {/* Vendor portal — each vendor sees only its own properties */}
              <Route path="/vendor/login" element={<VendorLogin />} />
              <Route path="/vendor" element={<VendorDashboard />} />

              {/* Agent portal */}
              <Route path="/agent/login" element={<AgentLogin />} />
              {/* Register: new agents wait for admin approval — they see nothing until approved */}
              <Route path="/agent/signup" element={<AgentSignup />} />
              <Route
                path="/agent"
                element={
                  <RequireRole role="agent">
                    <AgentLayout />
                  </RequireRole>
                }
              >
                <Route index element={<AgentHome />} />
                <Route path="listings" element={<AgentDashboard />} />
                <Route path="new" element={<AgentPropertyForm />} />
                <Route path="edit/:slug" element={<AgentPropertyForm />} />
                <Route path="requests" element={<AgentRequests />} />
                <Route path="messages" element={<AgentMessages />} />
                <Route path="profile" element={<AgentProfileEdit />} />
                <Route path="price-requests" element={<AgentPriceRequests />} />
              </Route>

              {/* Agent workspace inside the MAIN website layout */}
              <Route path="/agent/delegations" element={
                <RequireRole role="agent"><AgentDelegations /></RequireRole>} />
              <Route path="/agent/planner" element={<RequireRole role="agent"><PlannerPage /></RequireRole>} />
              <Route path="/agent/delegations/:id" element={
                <RequireRole role="agent"><div className="container-luxe py-6"><AgentDelegationDetail /></div></RequireRole>} />
              <Route path="/agent/bookings" element={
                <RequireRole role="agent"><AgentBookings /></RequireRole>} />
              {/* one booking (agent = client side, admin = landlord side) and the inbox */}
              <Route path="/booking/:id" element={<BookingPage />} />
              <Route path="/booking/:id/:tab" element={<BookingPage />} />
              <Route path="/inbox" element={<InboxPage />} />
              <Route path="/agent/quotations" element={
                <RequireRole role="agent"><div className="container-luxe py-6"><AgentQuotations /></div></RequireRole>} />

              {/* Quotation A4 print page (bare, like brochures) */}
              <Route path="/quotation/:id" element={<QuotationPage />} />

              {/* Private proposal (no login, secure token) */}
              <Route path="/proposal/:token" element={<ProposalPage />} />
              <Route path="/proposal/:token/property/:pid" element={<ProposalPropertyPage />} />
              <Route path="/p/:token" element={<SharedPropertyPage />} />
              <Route path="/s/:token" element={<SharedSelectionPage />} />
              <Route path="/allocation-list" element={<AllocationListPage />} />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
            </Suspense>
          </main>
          {!isPrint && <Suspense fallback={null}><Assistant /></Suspense>}
          {!isPrint && <MobileTabBar />}
          {!isPrint && !isPortal && <SiteFooter />}
        </div>
        </SavedProvider>
        </CallProvider>
      </ToastProvider>
    </AuthProvider>
  );
}
