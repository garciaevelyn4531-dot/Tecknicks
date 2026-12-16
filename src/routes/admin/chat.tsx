import { createFileRoute } from "@tanstack/react-router";
import { Suspense, lazy } from "react";
import { RouteSpinner } from "@/components/ProtectedRoute";

const Page = lazy(() => import("@/pages/admin/LiveChat"));

export const Route = createFileRoute("/admin/chat")({
  ssr: false,
  component: () => (
    <Suspense fallback={<RouteSpinner />}>
      <Page />
    </Suspense>
  ),
});
