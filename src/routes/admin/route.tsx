import { createFileRoute } from "@tanstack/react-router";
import { Suspense, lazy } from "react";
import { ProtectedRoute, RouteSpinner } from "@/components/ProtectedRoute";

const AdminLayout = lazy(() => import("@/components/AdminLayout"));

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Admin — Teknicks" },
      { name: "description", content: "Teknicks administration area." },
      { property: "og:title", content: "Admin — Teknicks" },
      { property: "og:description", content: "Manage members, tasks, payments and settings." },
    ],
  }),
  component: AdminRoute,
});

function AdminRoute() {
  return (
    <ProtectedRoute requiredRole="admin">
      <Suspense fallback={<RouteSpinner />}>
        <AdminLayout />
      </Suspense>
    </ProtectedRoute>
  );
}
