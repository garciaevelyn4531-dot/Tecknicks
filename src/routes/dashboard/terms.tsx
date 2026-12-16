import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/dashboard/TermsConditions";

export const Route = createFileRoute("/dashboard/terms")({
  ssr: false,
  component: Page,
});
