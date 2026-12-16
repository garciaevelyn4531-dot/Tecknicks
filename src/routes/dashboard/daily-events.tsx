import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/dashboard/DailyEvents";

export const Route = createFileRoute("/dashboard/daily-events")({
  ssr: false,
  component: Page,
});
