import React from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import {
  FaTachometerAlt,
  FaHandHoldingMedical,
  FaHistory,
  FaUserCheck,
  FaUserCog,
  FaUserShield,
  FaUsers,
  FaClipboardCheck,
  FaHome,
} from "react-icons/fa";
import { Navbar } from "./Navbar";
import { Footer } from "./Footer";
import { useAuth } from "../../context/AuthContext";

export const MainLayout: React.FC = () => {
  const location = useLocation();

  return (
    <div className="min-h-screen flex flex-col bg-base-100">
      <Navbar />
      <main key={location.pathname} className="flex-1 animate-page-enter">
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

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? "active bg-error text-white font-semibold transition-all duration-200"
      : "hover:bg-base-200 transition-all duration-200";

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <div className="breadcrumbs text-sm mb-4 bg-base-200/60 px-4 py-2 rounded-lg">
        <ul>
          <li>
            <Link
              to="/"
              className="flex items-center gap-1 hover:text-error transition-colors"
            >
              <FaHome /> Home
            </Link>
          </li>
          {pathSegments.map((seg, idx) => {
            const url = "/" + pathSegments.slice(0, idx + 1).join("/");
            return (
              <li key={url} className="capitalize">
                <Link to={url} className="hover:text-error transition-colors">
                  {seg.replace("-", " ")}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-3">
          <div className="card bg-base-100 border border-base-200 shadow-xs">
            <div className="card-body p-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-base-content/60 px-3 pt-2">
                {adminMode ? "Admin Controls" : "Member Menu"}
              </h3>
              <ul className="menu menu-md gap-1 w-full">
                {!adminMode ? (
                  <>
                    <li>
                      <NavLink to="/dashboard" end className={linkClass}>
                        <FaTachometerAlt /> Overview & Requests
                      </NavLink>
                    </li>
                    <li>
                      <NavLink
                        to="/dashboard/donor-apply"
                        className={linkClass}
                      >
                        <FaUserCheck /> Donor Verification
                      </NavLink>
                    </li>
                    <li>
                      <NavLink to="/dashboard/donations" className={linkClass}>
                        <FaHistory /> Donation History
                      </NavLink>
                    </li>
                    <li>
                      <NavLink to="/dashboard/profile" className={linkClass}>
                        <FaUserCog /> Profile Settings
                      </NavLink>
                    </li>
                    {isAdmin && (
                      <>
                        <div className="divider my-1"></div>
                        <li>
                          <NavLink
                            to="/admin"
                            className="text-error font-semibold"
                          >
                            <FaUserShield /> Switch to Admin Panel
                          </NavLink>
                        </li>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <li>
                      <NavLink to="/admin" end className={linkClass}>
                        <FaUserShield /> Admin Overview
                      </NavLink>
                    </li>
                    <li>
                      <NavLink to="/admin/applications" className={linkClass}>
                        <FaClipboardCheck /> Donor Applications
                      </NavLink>
                    </li>
                    <li>
                      <NavLink to="/admin/users" className={linkClass}>
                        <FaUsers /> Manage Users
                      </NavLink>
                    </li>
                    <div className="divider my-1"></div>
                    <li>
                      <NavLink to="/dashboard">
                        <FaHandHoldingMedical /> User Dashboard
                      </NavLink>
                    </li>
                  </>
                )}
              </ul>
            </div>
          </div>
        </aside>

        <section
          key={location.pathname}
          className="lg:col-span-9 animate-page-enter"
        >
          <Outlet />
        </section>
      </div>
    </div>
  );
};
