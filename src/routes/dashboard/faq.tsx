import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/dashboard/FAQ";

export const Route = createFileRoute("/dashboard/faq")({
  ssr: false,
  component: Page,
});
