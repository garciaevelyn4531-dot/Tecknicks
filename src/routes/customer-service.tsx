import { createFileRoute } from "@tanstack/react-router";
import CustomerService from "@/pages/CustomerService";

export const Route = createFileRoute("/customer-service")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Customer Service — Teknicks" },
      {
        name: "description",
        content: "Chat with Teknicks support for help with tasks, payments and your account.",
      },
      { property: "og:title", content: "Customer Service — Teknicks" },
      { property: "og:description", content: "Get live help from the Teknicks support team." },
    ],
  }),
  component: CustomerService,
});
