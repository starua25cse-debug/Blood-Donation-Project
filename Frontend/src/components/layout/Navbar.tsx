import React, { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import {
  ChevronDown,
  ClipboardCheck,
  Droplet,
  FileClock,
  HeartHandshake,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../../context/useAuth";

export const Navbar: React.FC = () => {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(e.target as Node)
      ) {
        setUserMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        setUserMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const closeMenus = () => {
    setMobileOpen(false);
    setUserMenuOpen(false);
  };

  const handleLogout = async () => {
    closeMenus();
    await logout();
    navigate("/login");
  };

  const desktopNavClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm transition-all duration-200 active:scale-[0.98] ${
      isActive
        ? "bg-red-50 text-red-700 font-medium shadow-2xs"
        : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100/80 font-normal"
    }`;

  const mobileNavClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm transition-all duration-200 active:scale-[0.98] ${
      isActive
        ? "bg-red-50 text-red-700 font-medium"
        : "text-zinc-700 hover:bg-zinc-100 font-normal"
    }`;

  return (
    <>
      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-zinc-200/90 transition-shadow duration-200">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Left: Mobile Trigger + Brand */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="lg:hidden p-2 -ml-2 rounded-lg text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 active:scale-95 transition-all duration-200 cursor-pointer"
            >
              <Menu className="w-5 h-5" strokeWidth={1.75} />
            </button>

            <Link
              to="/"
              className="inline-flex items-center gap-2.5 text-zinc-900 group"
            >
              <span className="w-8 h-8 rounded-lg bg-red-600 text-white flex items-center justify-center transition-all duration-200 group-hover:bg-red-700 group-hover:scale-105 group-active:scale-95">
                <Droplet className="w-4 h-4 fill-current" strokeWidth={1.75} />
              </span>
              <span className="text-lg font-semibold tracking-tight">
                LifeDrop
              </span>
            </Link>
          </div>

          {/* Center: Desktop Nav */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-1"
          >
            <NavLink to="/" end className={desktopNavClass}>
              Overview
            </NavLink>
            <NavLink to="/requests" className={desktopNavClass}>
              Blood Requests
            </NavLink>
            <NavLink to="/donors" className={desktopNavClass}>
              Emergency Donors
            </NavLink>
            <NavLink to="/about" className={desktopNavClass}>
              About Us
            </NavLink>
            {isAuthenticated && (
              <NavLink to="/dashboard" className={desktopNavClass}>
                My Dashboard
              </NavLink>
            )}
            {isAdmin && (
              <NavLink to="/admin" className={desktopNavClass}>
                <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
                Admin
              </NavLink>
            )}
          </nav>

          {/* Right: Auth / Account Menu */}
          <div className="flex items-center gap-2">
            {!isAuthenticated ? (
              <>
                <Link
                  to="/login"
                  className="px-3 py-1.5 rounded-lg text-sm font-medium text-zinc-700 hover:text-zinc-900 hover:bg-zinc-100 active:scale-[0.98] transition-all duration-200"
                >
                  Sign in
                </Link>
                <Link
                  to="/signup"
                  className="btn btn-sm h-9 px-4 bg-red-600 hover:bg-red-700 text-white border-0 text-sm"
                >
                  Join as Donor
                </Link>
              </>
            ) : (
              <div className="relative" ref={userMenuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  aria-expanded={userMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-2 h-9 px-2.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 hover:border-zinc-300 active:scale-[0.98] text-sm transition-all duration-200 cursor-pointer"
                >
                  <span className="font-mono-num text-xs font-semibold px-1.5 py-0.5 rounded bg-red-600 text-white">
                    {user?.blood_group}
                  </span>
                  <span className="hidden sm:inline font-medium text-zinc-800 max-w-28 truncate">
                    {user?.first_name}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-zinc-500 transition-transform duration-200 ease-out ${
                      userMenuOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                <div
                  role="menu"
                  aria-hidden={!userMenuOpen}
                  className={`absolute right-0 mt-2 w-60 origin-top-right bg-white border border-zinc-200 rounded-xl shadow-lg py-1.5 z-50 transition-all duration-200 ease-out ${
                    userMenuOpen
                      ? "opacity-100 scale-100 translate-y-0 visible pointer-events-auto"
                      : "opacity-0 scale-95 -translate-y-1.5 invisible pointer-events-none"
                  }`}
                >
                  <div className="px-3.5 py-2 border-b border-zinc-100">
                    <p className="text-sm font-medium text-zinc-900 truncate">
                      {user?.first_name} {user?.last_name}
                    </p>
                    <p className="text-xs text-zinc-500 truncate">
                      @{user?.username} ·{" "}
                      {user?.is_verified ? "Verified donor" : "Member"}
                    </p>
                  </div>

                  <div className="py-1 px-1.5 space-y-0.5" onClick={closeMenus}>
                    <Link
                      to="/dashboard"
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-zinc-700 hover:bg-zinc-100 transition-colors"
                    >
                      <LayoutDashboard
                        className="w-4 h-4 text-zinc-500"
                        strokeWidth={1.75}
                      />
                      Dashboard
                    </Link>
                    <Link
                      to="/dashboard/donor-apply"
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-zinc-700 hover:bg-zinc-100 transition-colors"
                    >
                      <UserCheck
                        className="w-4 h-4 text-zinc-500"
                        strokeWidth={1.75}
                      />
                      Donor Verification
                    </Link>
                    <Link
                      to="/dashboard/donations"
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-zinc-700 hover:bg-zinc-100 transition-colors"
                    >
                      <History
                        className="w-4 h-4 text-zinc-500"
                        strokeWidth={1.75}
                      />
                      Donation History
                    </Link>
                    <Link
                      to="/dashboard/profile"
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-zinc-700 hover:bg-zinc-100 transition-colors"
                    >
                      <Settings
                        className="w-4 h-4 text-zinc-500"
                        strokeWidth={1.75}
                      />
                      Profile Settings
                    </Link>
                    {isAdmin && (
                      <Link
                        to="/admin"
                        role="menuitem"
                        tabIndex={userMenuOpen ? 0 : -1}
                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-red-700 font-medium hover:bg-red-50 transition-colors"
                      >
                        <ClipboardCheck
                          className="w-4 h-4 text-red-600"
                          strokeWidth={1.75}
                        />
                        Admin Console
                      </Link>
                    )}
                  </div>

                  <div className="border-t border-zinc-100 mt-1 pt-1 px-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      tabIndex={userMenuOpen ? 0 : -1}
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" strokeWidth={1.75} />
                      Sign out
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      <div
        className={`fixed inset-0 z-50 lg:hidden transition-visibility duration-300 ${
          mobileOpen
            ? "visible pointer-events-auto"
            : "invisible pointer-events-none"
        }`}
        role="dialog"
        aria-modal="true"
        aria-hidden={!mobileOpen}
      >
        <div
          className={`fixed inset-0 bg-zinc-950/40 backdrop-blur-[2px] transition-opacity duration-300 ease-out ${
            mobileOpen ? "opacity-100" : "opacity-0"
          }`}
          onClick={() => setMobileOpen(false)}
        />

        <aside
          className={`fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white border-r border-zinc-200 shadow-2xl flex flex-col justify-between p-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
              <Link
                to="/"
                onClick={closeMenus}
                className="inline-flex items-center gap-2 text-zinc-900 font-semibold"
              >
                <span className="w-7 h-7 rounded-lg bg-red-600 text-white flex items-center justify-center">
                  <Droplet className="w-3.5 h-3.5 fill-current" />
                </span>
                LifeDrop
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 active:scale-95 transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="space-y-1" onClick={closeMenus}>
              <NavLink to="/" end className={mobileNavClass}>
                Overview
              </NavLink>
              <NavLink to="/requests" className={mobileNavClass}>
                Blood Requests
              </NavLink>
              <NavLink to="/donors" className={mobileNavClass}>
                Emergency Donors
              </NavLink>
              <NavLink to="/about" className={mobileNavClass}>
                About Us
              </NavLink>
              {isAuthenticated && (
                <>
                  <div className="pt-3 pb-1 px-3 text-xs font-medium text-zinc-400">
                    Workspace
                  </div>
                  <NavLink to="/dashboard" end className={mobileNavClass}>
                    <LayoutDashboard className="w-4 h-4" strokeWidth={1.75} />
                    Overview & Requests
                  </NavLink>
                  <NavLink
                    to="/dashboard/donor-apply"
                    className={mobileNavClass}
                  >
                    <UserCheck className="w-4 h-4" strokeWidth={1.75} />
                    Donor Verification
                  </NavLink>
                  <NavLink to="/dashboard/donations" className={mobileNavClass}>
                    <History className="w-4 h-4" strokeWidth={1.75} />
                    Donation History
                  </NavLink>
                  <NavLink to="/dashboard/profile" className={mobileNavClass}>
                    <Settings className="w-4 h-4" strokeWidth={1.75} />
                    Profile Settings
                  </NavLink>
                </>
              )}
              {isAdmin && (
                <>
                  <div className="pt-3 pb-1 px-3 text-xs font-medium text-zinc-400">
                    Administration
                  </div>
                  <NavLink to="/admin" end className={mobileNavClass}>
                    <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
                    Admin Overview
                  </NavLink>
                  <NavLink to="/admin/applications" className={mobileNavClass}>
                    <ClipboardCheck className="w-4 h-4" strokeWidth={1.75} />
                    Applications
                  </NavLink>
                  <NavLink to="/admin/users" className={mobileNavClass}>
                    <Users className="w-4 h-4" strokeWidth={1.75} />
                    Users & Records
                  </NavLink>
                  <NavLink to="/admin/donors" className={mobileNavClass}>
                    <HeartHandshake className="w-4 h-4" strokeWidth={1.75} />
                    Verified Donors
                  </NavLink>
                  <NavLink to="/admin/audit-logs" className={mobileNavClass}>
                    <FileClock className="w-4 h-4" strokeWidth={1.75} />
                    Audit Logs
                  </NavLink>
                </>
              )}
            </nav>
          </div>

          <div className="pt-4 border-t border-zinc-100">
            {!isAuthenticated ? (
              <div className="grid grid-cols-2 gap-2" onClick={closeMenus}>
                <Link
                  to="/login"
                  className="btn btn-sm h-9 bg-white border border-zinc-200 text-zinc-700"
                >
                  Sign in
                </Link>
                <Link
                  to="/signup"
                  className="btn btn-sm h-9 bg-red-600 text-white border-0"
                >
                  Join
                </Link>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 h-9 rounded-lg border border-red-200 text-sm font-medium text-red-600 hover:bg-red-50 active:scale-[0.98] transition-all cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            )}
          </div>
        </aside>
      </div>
    </>
  );
};
