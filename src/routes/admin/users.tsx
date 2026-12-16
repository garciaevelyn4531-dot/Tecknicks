import { createFileRoute } from "@tanstack/react-router";
import { Suspense, lazy } from "react";
import { RouteSpinner } from "@/components/ProtectedRoute";

const Page = lazy(() => import("@/pages/admin/AdminUsers"));

export const Route = createFileRoute("/admin/users")({
  ssr: false,
  component: () => (
    <Suspense fallback={<RouteSpinner />}>
      <Page />
    </Suspense>
  ),
});
