import { createFileRoute } from "@tanstack/react-router";
import About from "@/pages/About";

export const Route = createFileRoute("/about")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "About Teknicks" },
      {
        name: "description",
        content: "Learn how Teknicks connects members with paid product review tasks worldwide.",
      },
      { property: "og:title", content: "About Teknicks" },
      {
        property: "og:description",
        content: "Our story, our mission and how the Teknicks task platform works.",
      },
    ],
  }),
  component: About,
});
