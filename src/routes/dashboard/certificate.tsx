import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/dashboard/Certificate";

export const Route = createFileRoute("/dashboard/certificate")({
  ssr: false,
  component: Page,
});
