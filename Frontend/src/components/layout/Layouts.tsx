import React from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  ChevronRight,
  ClipboardCheck,
  FileClock,
  HeartHandshake,
  History,
  Home,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { Navbar } from "./Navbar";
import { Footer } from "./Footer";
import { fetchAdminDashboardStats } from "../../api/admin";
import { useAuth } from "../../context/useAuth";

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  "donor-apply": "Donor Verification",
  donations: "Donation History",
  profile: "Profile Settings",
  admin: "Admin Console",
  applications: "Donor Applications",
  users: "User & Record Controls",
  donors: "Verified Donors",
  "audit-logs": "Audit Logs",
};

export const MainLayout: React.FC = () => {
  const location = useLocation();

  const topRouteKey = location.pathname.startsWith("/dashboard")
    ? "dashboard-shell"
    : location.pathname.startsWith("/admin")
      ? "admin-shell"
      : location.pathname;

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 text-zinc-900">
      <Navbar />
      <main key={topRouteKey} className="flex-1 animate-page-enter">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};

export const DashboardLayout: React.FC<{ adminMode?: boolean }> = ({
  adminMode = false,
}) => {
  const { isAdmin } = useAuth();
  const location = useLocation();
  const pathSegments = location.pathname.split("/").filter(Boolean);

  const { data: adminStats } = useQuery({
    queryKey: ["admin-stats"],
    enabled: isAdmin,
    refetchInterval: 60_000,
    queryFn: fetchAdminDashboardStats,
  });
  const pendingAppsCount = adminStats?.donors?.pending_applications ?? 0;

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 h-9 px-3 rounded-lg text-sm transition-all duration-200 whitespace-nowrap ${
      isActive
        ? "bg-red-50 text-red-700 font-medium border border-red-200/70 shadow-2xs"
        : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100/80"
    }`;

  const memberLinks = [
    { to: "/dashboard", label: "Overview", icon: LayoutDashboard, end: true },
    {
      to: "/dashboard/donor-apply",
      label: "Donor Verification",
      icon: UserCheck,
    },
    { to: "/dashboard/donations", label: "Donation History", icon: History },
    { to: "/dashboard/profile", label: "Profile Settings", icon: Settings },
  ];

  const adminLinks = [
    { to: "/admin", label: "Admin Overview", icon: ShieldCheck, end: true },
    {
      to: "/admin/applications",
      label: "Donor Applications",
      icon: ClipboardCheck,
    },
    { to: "/admin/users", label: "Users & Records", icon: Users },
    {
      to: "/admin/donors",
      label: "Verified Donors",
      icon: HeartHandshake,
    },
    { to: "/admin/audit-logs", label: "Audit Logs", icon: FileClock },
  ];

  const links = adminMode ? adminLinks : memberLinks;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Breadcrumbs */}
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs text-zinc-500 mb-6"
      >
        <Link
          to="/"
          className="inline-flex items-center gap-1 hover:text-zinc-900 transition-colors"
        >
          <Home className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Home</span>
        </Link>
        {pathSegments.map((seg, idx) => {
          const url = "/" + pathSegments.slice(0, idx + 1).join("/");
          const isLast = idx === pathSegments.length - 1;
          const label = SEGMENT_LABELS[seg] || seg.replace(/-/g, " ");
          return (
            <React.Fragment key={url}>
              <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              {isLast ? (
                <span className="font-medium text-zinc-800">{label}</span>
              ) : (
                <Link
                  to={url}
                  className="hover:text-zinc-900 transition-colors"
                >
                  {label}
                </Link>
              )}
            </React.Fragment>
          );
        })}
      </nav>

      {/* Mobile Horizontal Quick-Nav */}
      <div className="lg:hidden mb-5 -mx-4 px-4 overflow-x-auto">
        <div className="flex items-center gap-2 pb-1">
          {links.map((item) => {
            const Icon = item.icon;
            const showPendingBadge =
              item.to === "/admin/applications" && pendingAppsCount > 0;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={linkClass}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{item.label}</span>
                {showPendingBadge && (
                  <span className="font-mono-num text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-red-600 text-white leading-none">
                    {pendingAppsCount > 99 ? "99+" : pendingAppsCount}
                  </span>
                )}
              </NavLink>
            );
          })}
          {isAdmin && (
            <Link
              to={adminMode ? "/dashboard" : "/admin"}
              className="flex items-center gap-2 h-9 px-3 rounded-lg text-sm border border-zinc-200 bg-white text-zinc-700 whitespace-nowrap hover:bg-zinc-50 transition-colors"
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>{adminMode ? "Member View" : "Admin Console"}</span>
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-24">
          <div className="surface-card p-3 space-y-3">
            <div>
              <p className="px-3 pt-1 pb-2 text-xs font-medium text-zinc-400">
                {adminMode ? "Administration" : "Member Workspace"}
              </p>
              <nav className="space-y-1">
                {links.map((item) => {
                  const Icon = item.icon;
                  const showPendingBadge =
                    item.to === "/admin/applications" && pendingAppsCount > 0;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={linkClass}
                    >
                      <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      <span className="flex-1">{item.label}</span>
                      {showPendingBadge && (
                        <span className="font-mono-num text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-red-600 text-white leading-none">
                          {pendingAppsCount > 99 ? "99+" : pendingAppsCount}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </nav>
            </div>

            {isAdmin && (
              <div className="pt-2 border-t border-zinc-100">
                <Link
                  to={adminMode ? "/dashboard" : "/admin"}
                  className="flex items-center justify-between h-9 px-3 rounded-lg text-sm font-medium text-zinc-700 hover:bg-zinc-100 transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <ArrowLeftRight
                      className="w-4 h-4 text-red-600"
                      strokeWidth={1.75}
                    />
                    {adminMode ? "Member Dashboard" : "Admin Console"}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    {!adminMode && pendingAppsCount > 0 && (
                      <span className="font-mono-num text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-red-600 text-white leading-none">
                        {pendingAppsCount > 99 ? "99+" : pendingAppsCount}
                      </span>
                    )}
                    <ChevronRight className="w-3.5 h-3.5 text-zinc-400" />
                  </span>
                </Link>
              </div>
            )}
          </div>
        </aside>

        {/* Main Panel */}
        <section
          key={location.pathname}
          className="lg:col-span-9 min-w-0 animate-page-enter"
        >
          <Outlet />
        </section>
      </div>
    </div>
  );
};
