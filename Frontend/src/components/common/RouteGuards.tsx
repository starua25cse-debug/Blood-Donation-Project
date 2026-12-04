import React from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { useAuth } from "../../context/useAuth";

const RouteLoader: React.FC = () => (
  <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6 animate-pulse">
    <div className="h-8 w-56 rounded-lg bg-zinc-200" />
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div className="h-28 rounded-xl bg-zinc-100 border border-zinc-200" />
      <div className="h-28 rounded-xl bg-zinc-100 border border-zinc-200" />
      <div className="h-28 rounded-xl bg-zinc-100 border border-zinc-200" />
    </div>
    <div className="h-64 rounded-xl bg-zinc-100 border border-zinc-200" />
  </div>
);

export const ProtectedRoute: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <RouteLoader />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Outlet />;
};

export const AdminRoute: React.FC = () => {
  const { isAuthenticated, isAdmin, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <RouteLoader />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!isAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
};

export const GuestRoute: React.FC = () => {
  const { isAuthenticated, isAdmin, isLoading } = useAuth();

  if (isLoading) {
    return <RouteLoader />;
  }

  if (isAuthenticated) {
    return <Navigate to={isAdmin ? "/admin" : "/dashboard"} replace />;
  }

  return <Outlet />;
};
