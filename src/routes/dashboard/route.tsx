import { createFileRoute } from "@tanstack/react-router";
import DashboardLayout from "@/components/DashboardLayout";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { BalanceProvider } from "@/context/BalanceContext";

export const Route = createFileRoute("/dashboard")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Dashboard — Teknicks" },
      { name: "description", content: "Your Teknicks tasks, balance and account activity." },
      { property: "og:title", content: "Dashboard — Teknicks" },
      { property: "og:description", content: "Track tasks, earnings and membership progress." },
    ],
  }),
  component: DashboardRoute,
});

function DashboardRoute() {
  return (
    <ProtectedRoute>
      <BalanceProvider>
        <DashboardLayout />
      </BalanceProvider>
    </ProtectedRoute>
  );
}
