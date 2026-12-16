import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/dashboard/Records";

export const Route = createFileRoute("/dashboard/records")({
  ssr: false,
  component: Page,
});
