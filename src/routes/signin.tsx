import { createFileRoute } from "@tanstack/react-router";
import SignIn from "@/pages/SignIn";

export const Route = createFileRoute("/signin")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sign In — Teknicks" },
      { name: "description", content: "Sign in to your Teknicks account to continue your tasks." },
      { property: "og:title", content: "Sign In — Teknicks" },
      { property: "og:description", content: "Access your Teknicks dashboard, tasks and wallet." },
    ],
  }),
  component: SignIn,
});
