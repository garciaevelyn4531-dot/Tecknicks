import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/dashboard/DashboardHome";

export const Route = createFileRoute("/dashboard/")({
  ssr: false,
  component: Page,
});
