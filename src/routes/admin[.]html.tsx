import { createFileRoute } from "@tanstack/react-router";
import { Navigate } from "react-router-dom";
import { RouteSpinner } from "@/components/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";
import SignIn from "@/pages/SignIn";

export const Route = createFileRoute("/admin.html")({
  ssr: false,
  component: AdminHtmlRoute,
});

function AdminHtmlRoute() {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) return <RouteSpinner />;
  if (isAuthenticated) {
    return <Navigate to={user?.role === "admin" ? "/admin" : "/"} replace />;
  }

  return <SignIn adminMode />;
}
