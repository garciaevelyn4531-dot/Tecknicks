import { createFileRoute } from "@tanstack/react-router";
import Testimonials from "@/pages/Testimonials";

export const Route = createFileRoute("/testimonials")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Member Testimonials — Teknicks" },
      {
        name: "description",
        content: "Read what Teknicks members say about completing tasks and getting paid.",
      },
      { property: "og:title", content: "Member Testimonials — Teknicks" },
      {
        property: "og:description",
        content: "Real stories from Teknicks members around the world.",
      },
    ],
  }),
  component: Testimonials,
});
