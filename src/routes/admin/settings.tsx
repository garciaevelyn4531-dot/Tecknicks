import { createFileRoute } from "@tanstack/react-router";
import { Suspense, lazy } from "react";
import { RouteSpinner } from "@/components/ProtectedRoute";

const Page = lazy(() => import("@/pages/admin/PlatformSettings"));

export const Route = createFileRoute("/admin/settings")({
  ssr: false,
  component: () => (
    <Suspense fallback={<RouteSpinner />}>
      <Page />
    </Suspense>
  ),
});
