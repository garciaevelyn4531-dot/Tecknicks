import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/admin/testimonial-media")({
  ssr: false,
  beforeLoad: () => {
    throw redirect({ to: "/admin/settings", replace: true });
  },
});
