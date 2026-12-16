import { createFileRoute } from "@tanstack/react-router";
import { Suspense, lazy } from "react";
import { RouteSpinner } from "@/components/ProtectedRoute";

const Page = lazy(() => import("@/pages/admin/TaskAssignment"));

export const Route = createFileRoute("/admin/tasks")({
  ssr: false,
  component: () => (
    <Suspense fallback={<RouteSpinner />}>
      <Page />
    </Suspense>
  ),
});
