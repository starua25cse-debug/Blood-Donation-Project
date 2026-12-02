import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { MainLayout, DashboardLayout } from "./components/layout/Layouts";
import {
  AdminRoute,
  GuestRoute,
  ProtectedRoute,
} from "./components/common/RouteGuards";
import { HomePage } from "./pages/HomePage";
import { BloodRequestsPage } from "./pages/BloodRequestsPage";
import { EmergencyDonorsPage } from "./pages/EmergencyDonorsPage";
import { LoginPage } from "./pages/auth/LoginPage";
import { SignupPage } from "./pages/auth/SignupPage";
import { ForgotPasswordPage } from "./pages/auth/ForgotPasswordPage";
import { UserDashboardPage } from "./pages/dashboard/UserDashboardPage";
import { DonationHistoryPage } from "./pages/dashboard/DonationHistoryPage";
import { ProfileSettingsPage } from "./pages/dashboard/ProfileSettingsPage";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { AdminApplicationsPage } from "./pages/admin/AdminApplicationsPage";
import { AdminUsersPage } from "./pages/admin/AdminUsersPage";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<MainLayout />}>
          {/* Public Routes */}
          <Route path="/" element={<HomePage />} />
          <Route path="/requests" element={<BloodRequestsPage />} />
          <Route path="/donors" element={<EmergencyDonorsPage />} />

          {/* Guest-Only Auth Routes */}
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Route>

          {/* Protected User Dashboard Routes */}
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<DashboardLayout />}>
              <Route index element={<UserDashboardPage />} />
              <Route path="donations" element={<DonationHistoryPage />} />
              <Route path="profile" element={<ProfileSettingsPage />} />
            </Route>
          </Route>

          {/* Protected Admin Routes */}
          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<DashboardLayout adminMode />}>
              <Route index element={<AdminDashboardPage />} />
              <Route path="applications" element={<AdminApplicationsPage />} />
              <Route path="users" element={<AdminUsersPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
