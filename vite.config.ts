// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { fileURLToPath } from "node:url";

import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    // Keep TanStack Start's server and browser entry points on their native
    // conditional exports. Prebundling the root package forces server-only
    // AsyncLocalStorage code into the browser bundle.
    plugins: [
      {
        name: "browser-async-hooks-shim",
        enforce: "pre",
        resolveId(source, _importer, options) {
          if (!options?.ssr && source === "node:async_hooks") {
            return fileURLToPath(new URL("./src/lib/browser-async-hooks.ts", import.meta.url));
          }
          return undefined;
        },
      },
    ],
    resolve: {
      alias: {
        // Migrated pages import router helpers from "react-router-dom";
        // this maps them onto TanStack Router.
        "react-router-dom": fileURLToPath(new URL("./src/lib/router-compat.tsx", import.meta.url)),
      },
    },
  },
});
