import { lazy, Suspense, useEffect } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router";
import { MainLayout, DashboardLayout } from "./components/layout/Layouts";
import {
  AdminRoute,
  GuestRoute,
  ProtectedRoute,
} from "./components/common/RouteGuards";

const HomePage = lazy(() =>
  import("./pages/HomePage").then((m) => ({ default: m.HomePage })),
);
const AboutPage = lazy(() =>
  import("./pages/AboutPage").then((m) => ({ default: m.AboutPage })),
);
const BloodRequestsPage = lazy(() =>
  import("./pages/BloodRequestsPage").then((m) => ({
    default: m.BloodRequestsPage,
  })),
);
const EmergencyDonorsPage = lazy(() =>
  import("./pages/EmergencyDonorsPage").then((m) => ({
    default: m.EmergencyDonorsPage,
  })),
);
const LoginPage = lazy(() =>
  import("./pages/auth/LoginPage").then((m) => ({ default: m.LoginPage })),
);
const SignupPage = lazy(() =>
  import("./pages/auth/SignupPage").then((m) => ({ default: m.SignupPage })),
);
const ForgotPasswordPage = lazy(() =>
  import("./pages/auth/ForgotPasswordPage").then((m) => ({
    default: m.ForgotPasswordPage,
  })),
);
const UserDashboardPage = lazy(() =>
  import("./pages/dashboard/UserDashboardPage").then((m) => ({
    default: m.UserDashboardPage,
  })),
);
const DonorApplyPage = lazy(() =>
  import("./pages/dashboard/DonorApplyPage").then((m) => ({
    default: m.DonorApplyPage,
  })),
);
const DonationHistoryPage = lazy(() =>
  import("./pages/dashboard/DonationHistoryPage").then((m) => ({
    default: m.DonationHistoryPage,
  })),
);
const ProfileSettingsPage = lazy(() =>
  import("./pages/dashboard/ProfileSettingsPage").then((m) => ({
    default: m.ProfileSettingsPage,
  })),
);
const AdminDashboardPage = lazy(() =>
  import("./pages/admin/AdminDashboardPage").then((m) => ({
    default: m.AdminDashboardPage,
  })),
);
const AdminApplicationsPage = lazy(() =>
  import("./pages/admin/AdminApplicationsPage").then((m) => ({
    default: m.AdminApplicationsPage,
  })),
);
const AdminUsersPage = lazy(() =>
  import("./pages/admin/AdminUsersPage").then((m) => ({
    default: m.AdminUsersPage,
  })),
);
const AdminDonorsPage = lazy(() =>
  import("./pages/admin/AdminDonorsPage").then((m) => ({
    default: m.AdminDonorsPage,
  })),
);
const AdminAuditLogsPage = lazy(() =>
  import("./pages/admin/AdminAuditLogsPage").then((m) => ({
    default: m.AdminAuditLogsPage,
  })),
);

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pathname]);

  return null;
}

function PageLoader() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
      <div className="h-36 rounded-2xl bg-white border border-zinc-200/80 animate-pulse" />
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route element={<MainLayout />}>
            {/* Public Routes */}
            <Route path="/" element={<HomePage />} />
            <Route path="/about" element={<AboutPage />} />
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
                <Route path="donor-apply" element={<DonorApplyPage />} />
                <Route path="donations" element={<DonationHistoryPage />} />
                <Route path="profile" element={<ProfileSettingsPage />} />
              </Route>
            </Route>

            {/* Protected Admin Routes */}
            <Route element={<AdminRoute />}>
              <Route path="/admin" element={<DashboardLayout adminMode />}>
                <Route index element={<AdminDashboardPage />} />
                <Route
                  path="applications"
                  element={<AdminApplicationsPage />}
                />
                <Route path="users" element={<AdminUsersPage />} />
                <Route path="donors" element={<AdminDonorsPage />} />
                <Route path="audit-logs" element={<AdminAuditLogsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
