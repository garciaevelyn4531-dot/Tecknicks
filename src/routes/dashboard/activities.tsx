import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/dashboard/ActivityInfo";

export const Route = createFileRoute("/dashboard/activities")({
  ssr: false,
  component: Page,
});
