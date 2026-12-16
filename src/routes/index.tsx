import { createFileRoute } from "@tanstack/react-router";
import Landing from "@/pages/Landing";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Teknicks — Earn With Product Review Tasks" },
      {
        name: "description",
        content:
          "Join Teknicks to complete product review tasks, grow your balance and unlock higher membership tiers.",
      },
      { property: "og:title", content: "Teknicks — Earn With Product Review Tasks" },
      {
        property: "og:description",
        content:
          "Complete product review tasks, track your earnings and upgrade your membership on Teknicks.",
      },
    ],
  }),
  component: Landing,
});
