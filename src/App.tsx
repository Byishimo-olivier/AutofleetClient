import React from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { SettingsProvider, useSettings } from "@/contexts/SettingContxt";
import DashboardPage from "@/pages/dashboard/DashboardPage";
import VehiclesPage from "@/pages/dashboard/AddVehiclesPage";
import Booking from "@/pages/dashboard/Booking";
import FeedbackPage from "@/pages/dashboard/FeedbackPage";
import AnalyticsPage from "@/pages/dashboard/AnalyticsPage";
import ProfilePage from "@/pages/dashboard/ProfilePage";
import SubscriptionPlansPage from "@/pages/dashboard/SubscriptionPlansPage";
import MyBookingsFeedbackPage from "@/pages/customer/MyBookingsFeedbackPage";
import Vehicle from "@/pages/customer/VehiclesPage";
import BOOKINGPAGE from "@/pages/customer/BookingPage";
import SupportPage from "@/pages/customer/SupportPage";
import LoginPage from "@/pages/auth/LoginPage";
import RegisterPage from "@/pages/auth/RegisterPage";
import ForgotPasswordPage from "@/pages/auth/ForgotPasswordPage";
import ResetPasswordPage from "@/pages/auth/ResetPasswordPage";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { FEATURES } from "@/config/features";
import AdminLayout from "@/components/layout/AdminLayout";
import SidebarLayout from "@/components/layout/SidebarLayout";
import HomePage from "@/pages/HomePage";
import LandingPage from "@/pages/LandingPage";
import VehicleDetailPage from "@/pages/VehicleDetailPage";
import ContractsPage from "@/pages/contracts/ContractsPage";
import ContractViewPage from "@/pages/contracts/ContractViewPage";
import "./App.css";
import ChatBot from "@/components/chatbot/ChatBot";

// Admin Pages
import AdminDashboard from "@/pages/admin/AdminDashboard";
import UserManagementPage from "@/pages/admin/UserManagementPage";
import UserEditPage from "@/pages/admin/UserEditPage";
import VehicleManagementPage from "@/pages/admin/VehicleManagementPage";
import BookingsManagementPage from "@/pages/admin/BookingsManagementPage";
import ReportsAnalyticsPage from "@/pages/admin/ReportsAnalyticsPage";
import DisputesSupportPage from "@/pages/admin/DisputesSupportPage";
import SystemSettingsPage from "@/pages/admin/SystemSettingsPage";
import NotificationsCenterPage from "@/pages/admin/NotificationsCenterPage";
import SubscriptionManagementPage from "@/pages/admin/SubscriptionManagementPage";

// Components
// ...existing code...

// Component to handle conditional ChatBot rendering
const ConditionalChatBot: React.FC = () => {
  const { settings } = useSettings();
  const location = useLocation();
  // Define routes where ChatBot should be hidden
  const excludedRoutes = ['/login', '/register', '/forgot-password', '/reset-password', '/'];
  const isExcludedRoute = excludedRoutes.includes(location.pathname);
  // Show ChatBot based on settings and current route
  const shouldShowChatBot = settings?.showChatBot !== false && !isExcludedRoute;
  return shouldShowChatBot ? <ChatBot /> : null;
};

function App() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <Router>
          <Routes>
            {/* Owner/Dashboard Routes */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute allowedRoles={['owner']}>
                  <SidebarLayout>
                    <DashboardPage />
                  </SidebarLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/Management-vehicles"
              element={
                <ProtectedRoute allowedRoles={['owner', 'admin']}>
                  <SidebarLayout>
                    <VehiclesPage />
                  </SidebarLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/booking"
              element={
                <ProtectedRoute allowedRoles={['owner', 'admin', 'customer']}>
                  <SidebarLayout>
                    <Booking />
                  </SidebarLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/feedback"
              element={
                <ProtectedRoute allowedRoles={['owner']}>
                  <SidebarLayout>
                    <FeedbackPage />
                  </SidebarLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/analytics"
              element={
                <ProtectedRoute allowedRoles={['owner']}>
                  <SidebarLayout>
                    <AnalyticsPage />
                  </SidebarLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute allowedRoles={['owner', 'customer', 'admin']}>
                  <SidebarLayout>
                    <ProfilePage />
                  </SidebarLayout>
                </ProtectedRoute>
              }
            />
            {FEATURES.subscriptions && (
              <Route
                path="/subscription-plans"
                element={
                  <ProtectedRoute allowedRoles={['owner']}>
                    <SidebarLayout>
                      <SubscriptionPlansPage />
                    </SidebarLayout>
                  </ProtectedRoute>
                }
              />
            )}
            {/* Customer Pages */}
            <Route
              path="/MyBookings"
              element={
                <ProtectedRoute allowedRoles={['customer']}>
                  <SidebarLayout>
                    <MyBookingsFeedbackPage />
                  </SidebarLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/Vehicles"
              element={
                <ProtectedRoute allowedRoles={['customer']}>
                  <SidebarLayout>
                    <Vehicle />
                  </SidebarLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/Booking/:vehicleId"
              element={
                <ProtectedRoute allowedRoles={['customer']}>
                  <SidebarLayout>
                    <BOOKINGPAGE />
                  </SidebarLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/Booking"
              element={
                <ProtectedRoute allowedRoles={['customer']}>
                  <SidebarLayout>
                    <BOOKINGPAGE />
                  </SidebarLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/Support"
              element={
                <ProtectedRoute allowedRoles={['customer']}>
                  <SidebarLayout>
                    <SupportPage />
                  </SidebarLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/home"
              element={<HomePage />}
            />
            <Route
              path="/"
              element={<LandingPage />}
            />
            {/* Rental contracts (owners issue, customers sign) */}
            <Route
              path="/contracts"
              element={
                <ProtectedRoute allowedRoles={['owner', 'admin', 'customer']}>
                  <SidebarLayout>
                    <ContractsPage />
                  </SidebarLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/contracts/:id"
              element={
                <ProtectedRoute allowedRoles={['owner', 'admin', 'customer']}>
                  <SidebarLayout>
                    <ContractViewPage />
                  </SidebarLayout>
                </ProtectedRoute>
              }
            />
            {/* Public vehicle details (linked from landing, home and the Vehicles page) */}
            <Route path="/vehicle/:id" element={<VehicleDetailPage />} />
            <Route
              path="/login"
              element={<LoginPage />}
            />
            <Route
              path="/register"
              element={<RegisterPage />}
            />
            <Route
              path="/forgot-password"
              element={<ForgotPasswordPage />}
            />
            <Route
              path="/reset-password"
              element={<ResetPasswordPage />}
            />
            <Route
              path="/reset-password/:token"
              element={<ResetPasswordPage />}
            />
            {/* Admin Routes */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminLayout>
                    <AdminDashboard />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminLayout>
                    <UserManagementPage />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users/:userId"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminLayout>
                    <UserEditPage />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/vehicles"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminLayout>
                    <VehicleManagementPage />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/bookings"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminLayout>
                    <BookingsManagementPage />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/reports"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminLayout>
                    <ReportsAnalyticsPage />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/disputes"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminLayout>
                    <DisputesSupportPage />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/settings"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminLayout>
                    <SystemSettingsPage />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/notifications"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminLayout>
                    <NotificationsCenterPage />
                  </AdminLayout>
                </ProtectedRoute>
              }
            />
            {FEATURES.subscriptions && (
              <Route
                path="/admin/subscriptions"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminLayout>
                      <SubscriptionManagementPage />
                    </AdminLayout>
                  </ProtectedRoute>
                }
              />
            )}
            {/* Catch all route - redirect to home for unauthenticated users */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <ConditionalChatBot />
        </Router>
      </SettingsProvider>
    </AuthProvider>
  );
}

export default App;

export type Settings = {
  // ...other settings properties
  showNavBar?: boolean;
  showChatBot?: boolean;
};
