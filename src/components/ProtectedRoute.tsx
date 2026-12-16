import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { isSuperAdmin } from "@/lib/userStore";

export function RouteSpinner() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
    </div>
  );
}

export function ProtectedRoute({
  children,
  requiredRole,
}: {
  children: ReactNode;
  requiredRole?: "admin" | "user";
}) {
  const { isAuthenticated, user, isLoading, impersonating } = useAuth();
  if (isLoading) return <RouteSpinner />;
  if (!isAuthenticated) return <Navigate to="/signin" replace />;
  const hasAdminAccess = Boolean(user && (user.role === 'admin' || isSuperAdmin(user.id)));
  if (requiredRole === 'admin' && !hasAdminAccess && !impersonating) {
    return <Navigate to="/signin" replace />;
  }
  if (requiredRole === 'user' && user?.role !== 'user' && !impersonating) {
    return <Navigate to="/signin" replace />;
  }
  return <>{children}</>;
}

export default ProtectedRoute;
