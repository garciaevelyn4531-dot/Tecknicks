import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/admin/live-chat")({
  ssr: false,
  beforeLoad: () => {
    throw redirect({ to: "/admin/chat", replace: true });
  },
});
