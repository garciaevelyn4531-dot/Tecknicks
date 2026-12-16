import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/dashboard/Notifications";

export const Route = createFileRoute("/dashboard/notifications")({
  ssr: false,
  component: Page,
});
