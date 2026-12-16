import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/dashboard/Profile";

export const Route = createFileRoute("/dashboard/profile")({
  ssr: false,
  component: Page,
});
