import { createFileRoute } from "@tanstack/react-router";
import Page from "@/pages/dashboard/Wallet";

export const Route = createFileRoute("/dashboard/wallet")({
  ssr: false,
  component: Page,
});
