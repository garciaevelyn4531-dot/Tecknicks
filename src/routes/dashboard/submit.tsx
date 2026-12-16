import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/dashboard/TaskSubmission";

export const Route = createFileRoute("/dashboard/submit")({
  ssr: false,
  component: Page,
});
