import { Routes, Route, useLocation, useNavigate, Navigate } from "react-router-dom";
import { useEffect } from "react";
import Navbar from "./components/Navbar.jsx";
import MobileTabBar from "./components/MobileTabBar.jsx";
import { SavedProvider } from "./context/SavedContext.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import { CallProvider } from "./context/CallContext.jsx";
import RequireRole from "./components/admin/RequireRole.jsx";
import { supabase, isSupabaseConfigured } from "./lib/supabase.js";

import HomePage from "./pages/HomePage.jsx";
import ListingsPage from "./pages/ListingsPage.jsx";
import PropertyDetailPage from "./pages/PropertyDetailPage.jsx";
import AgentsPage from "./pages/AgentsPage.jsx";
import AgentProfilePage from "./pages/AgentProfilePage.jsx";
import AboutPage from "./pages/AboutPage.jsx";
import ContactPage from "./pages/ContactPage.jsx";
import BrochurePage from "./pages/BrochurePage.jsx";
import WishlistPage from "./pages/WishlistPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";

import AdminLayout from "./pages/admin/AdminLayout.jsx";
import AdminLogin from "./pages/admin/AdminLogin.jsx";
import AdminDashboard from "./pages/admin/AdminDashboard.jsx";
import AdminPropertyForm from "./pages/admin/AdminPropertyForm.jsx";
import AdminAgents from "./pages/admin/AdminAgents.jsx";
import AdminAgentForm from "./pages/admin/AdminAgentForm.jsx";
import AdminMessages from "./pages/admin/AdminMessages.jsx";
import AdminRequests from "./pages/admin/AdminRequests.jsx";

import AgentLogin from "./pages/agent/AgentLogin.jsx";
import AgentSignup from "./pages/agent/AgentSignup.jsx";
import AgentLayout from "./pages/agent/AgentLayout.jsx";
import AgentDashboard from "./pages/agent/AgentDashboard.jsx";
import AgentPropertyForm from "./pages/agent/AgentPropertyForm.jsx";
import AgentProfileEdit from "./pages/agent/AgentProfileEdit.jsx";
import AgentRequests from "./pages/agent/AgentRequests.jsx";
import AgentMessages from "./pages/agent/AgentMessages.jsx";
import AgentHome from "./pages/agent/AgentHome.jsx";
import AgentDelegations from "./pages/agent/AgentDelegations.jsx";
import AgentDelegationDetail from "./pages/agent/AgentDelegationDetail.jsx";
import AgentBookings from "./pages/agent/AgentBookings.jsx";
import AgentQuotations from "./pages/agent/AgentQuotations.jsx";
import AgentPriceRequests from "./pages/agent/AgentPriceRequests.jsx";
import QuotationPage from "./pages/agent/QuotationPage.jsx";
import AdminPriceRequests from "./pages/admin/AdminPriceRequests.jsx";
import AdminInventory from "./pages/admin/AdminInventory.jsx";
import AdminDelegations from "./pages/admin/AdminDelegations.jsx";
import ProposalPage from "./pages/ProposalPage.jsx";
import ProposalPropertyPage from "./pages/ProposalPropertyPage.jsx";
import SharedPropertyPage from "./pages/SharedPropertyPage.jsx";
import AllocationListPage from "./pages/AllocationListPage.jsx";
import AdminDirectory from "./pages/admin/AdminDirectory.jsx";
import AdminCalendar from "./pages/admin/AdminCalendar.jsx";
import AdminReport from "./pages/admin/AdminReport.jsx";
import AdminProposals from "./pages/admin/AdminProposals.jsx";
import AdminPropertyReports from "./pages/admin/AdminPropertyReports.jsx";

import CustomerLogin from "./pages/customer/CustomerLogin.jsx";
import CustomerSignup from "./pages/customer/CustomerSignup.jsx";
import CustomerLayout from "./pages/customer/CustomerLayout.jsx";
import CustomerProfile from "./pages/customer/CustomerProfile.jsx";
import CustomerWishlist from "./pages/customer/CustomerWishlist.jsx";
import CustomerMessages from "./pages/customer/CustomerMessages.jsx";

import AdminInbox from "./pages/admin/AdminInbox.jsx";
import VendorLogin from "./pages/vendor/VendorLogin.jsx";
import VendorDashboard from "./pages/vendor/VendorDashboard.jsx";

import ForgotPassword from "./pages/auth/ForgotPassword.jsx";
import ResetPassword from "./pages/auth/ResetPassword.jsx";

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
    pathname.startsWith("/allocation-list") ||
    pathname.startsWith("/brochure");
  // Portal pages (admin / agent workspace / customer account) keep their own
  // sidebars — footer stays off there, but the SAME main navbar shows on top.
  const isPortal =
    pathname.startsWith("/admin") ||
    pathname === "/agent" ||
    (pathname.startsWith("/agent/") &&
      !/^\/agent\/(delegations|bookings|quotations)/.test(pathname)) ||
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
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/listings" element={<ListingsPage />} />
              <Route path="/property/:slug" element={<PropertyDetailPage />} />
              <Route path="/brochure/:slug" element={<BrochurePage />} />
              <Route path="/agents" element={<AgentsPage />} />
              <Route path="/agents/:slug" element={<AgentProfilePage />} />
              <Route path="/wishlist" element={<WishlistPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/contact" element={<ContactPage />} />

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
                <Route path="directory" element={<AdminDirectory />} />
                <Route path="calendar" element={<AdminCalendar />} />
                <Route path="report" element={<AdminReport />} />
                <Route path="proposals" element={<AdminProposals />} />
                <Route path="property-reports" element={<AdminPropertyReports />} />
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
                <RequireRole role="agent"><div className="container-luxe py-6"><AgentDelegations /></div></RequireRole>} />
              <Route path="/agent/delegations/:id" element={
                <RequireRole role="agent"><div className="container-luxe py-6"><AgentDelegationDetail /></div></RequireRole>} />
              <Route path="/agent/bookings" element={
                <RequireRole role="agent"><div className="container-luxe py-6"><AgentBookings /></div></RequireRole>} />
              <Route path="/agent/quotations" element={
                <RequireRole role="agent"><div className="container-luxe py-6"><AgentQuotations /></div></RequireRole>} />

              {/* Quotation A4 print page (bare, like brochures) */}
              <Route path="/quotation/:id" element={<QuotationPage />} />

              {/* Private proposal (no login, secure token) */}
              <Route path="/proposal/:token" element={<ProposalPage />} />
              <Route path="/proposal/:token/property/:pid" element={<ProposalPropertyPage />} />
              <Route path="/p/:token" element={<SharedPropertyPage />} />
              <Route path="/allocation-list" element={<AllocationListPage />} />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </main>
          {!isPrint && <MobileTabBar />}
          {/* Slim copyright-only footer */}
          {!isPrint && !isPortal && (
            <footer className="bg-charcoal py-5 text-center text-xs text-white/60">
              © {new Date().getFullYear()} Rebook. All rights reserved.
            </footer>
          )}
        </div>
        </SavedProvider>
        </CallProvider>
      </ToastProvider>
    </AuthProvider>
  );
}
