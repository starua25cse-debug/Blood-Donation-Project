import React from "react";
import { Link, NavLink, useNavigate } from "react-router";
import {
  FaBars,
  FaHandHoldingHeart,
  FaSignOutAlt,
  FaUserShield,
  FaTachometerAlt,
  FaUserCircle,
} from "react-icons/fa";
import { useAuth } from "../../context/AuthContext";

export const Navbar: React.FC = () => {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    isActive
      ? "font-semibold text-error bg-error/10 rounded-lg"
      : "font-medium hover:text-error";

  return (
    <header className="sticky top-0 z-40 bg-base-100/95 backdrop-blur border-b border-base-200 shadow-xs">
      <div className="navbar max-w-7xl mx-auto px-4">
        <div className="navbar-start">
          <div className="dropdown">
            <div tabIndex={0} role="button" className="btn btn-ghost lg:hidden">
              <FaBars className="text-lg" />
            </div>
            <ul
              tabIndex={0}
              className="menu menu-sm dropdown-content bg-base-100 rounded-box z-50 mt-3 w-56 p-2 shadow-lg border border-base-200"
            >
              <li>
                <NavLink to="/" className={navLinkClass}>
                  Home
                </NavLink>
              </li>
              <li>
                <NavLink to="/requests" className={navLinkClass}>
                  Blood Requests
                </NavLink>
              </li>
              <li>
                <NavLink to="/donors" className={navLinkClass}>
                  Emergency Donors
                </NavLink>
              </li>
              {isAuthenticated && (
                <li>
                  <NavLink to="/dashboard" className={navLinkClass}>
                    My Dashboard
                  </NavLink>
                </li>
              )}
              {isAdmin && (
                <li>
                  <NavLink to="/admin" className={navLinkClass}>
                    Admin Panel
                  </NavLink>
                </li>
              )}
            </ul>
          </div>

          <Link
            to="/"
            className="flex items-center gap-2 text-xl font-bold text-error"
          >
            <FaHandHoldingHeart className="text-2xl" />
            <span>LifeDrop</span>
          </Link>
        </div>

        <div className="navbar-center hidden lg:flex">
          <ul className="menu menu-horizontal px-1 gap-1">
            <li>
              <NavLink to="/" className={navLinkClass}>
                Home
              </NavLink>
            </li>
            <li>
              <NavLink to="/requests" className={navLinkClass}>
                Blood Requests
              </NavLink>
            </li>
            <li>
              <NavLink to="/donors" className={navLinkClass}>
                Emergency Donors
              </NavLink>
            </li>
            {isAuthenticated && (
              <li>
                <NavLink to="/dashboard" className={navLinkClass}>
                  Dashboard
                </NavLink>
              </li>
            )}
            {isAdmin && (
              <li>
                <NavLink to="/admin" className={navLinkClass}>
                  <FaUserShield /> Admin Panel
                </NavLink>
              </li>
            )}
          </ul>
        </div>

        <div className="navbar-end gap-2">
          {!isAuthenticated ? (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm">
                Login
              </Link>
              <Link to="/signup" className="btn btn-error btn-sm text-white">
                Join as Donor
              </Link>
            </>
          ) : (
            <div className="dropdown dropdown-end">
              <div
                tabIndex={0}
                role="button"
                className="btn btn-ghost btn-sm gap-2 border border-base-300"
              >
                <FaUserCircle className="text-lg text-error" />
                <span className="hidden sm:inline font-medium">
                  {user?.username}
                </span>
                <span className="badge badge-error badge-xs text-white font-bold">
                  {user?.blood_group}
                </span>
              </div>
              <ul
                tabIndex={0}
                className="menu menu-sm dropdown-content bg-base-100 rounded-box z-50 mt-3 w-56 p-2 shadow-lg border border-base-200"
              >
                <li className="menu-title px-3 py-1">
                  <span className="text-xs text-base-content/70">
                    {user?.first_name} {user?.last_name} ({user?.role})
                  </span>
                </li>
                <li>
                  <Link to="/dashboard">
                    <FaTachometerAlt /> User Dashboard
                  </Link>
                </li>
                {isAdmin && (
                  <li>
                    <Link to="/admin" className="text-error font-semibold">
                      <FaUserShield /> Admin Dashboard
                    </Link>
                  </li>
                )}
                <li>
                  <Link to="/dashboard/profile">
                    <FaUserCircle /> Profile Settings
                  </Link>
                </li>
                <div className="divider my-1"></div>
                <li>
                  <button onClick={handleLogout} className="text-error">
                    <FaSignOutAlt /> Logout
                  </button>
                </li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
