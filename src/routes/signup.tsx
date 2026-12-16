import { createFileRoute } from "@tanstack/react-router";
import SignUp from "@/pages/SignUp";

export const Route = createFileRoute("/signup")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Create Account — Teknicks" },
      {
        name: "description",
        content: "Create your Teknicks account and start completing product review tasks today.",
      },
      { property: "og:title", content: "Create Account — Teknicks" },
      {
        property: "og:description",
        content: "Register in minutes and begin earning with Teknicks product tasks.",
      },
    ],
  }),
  component: SignUp,
});
