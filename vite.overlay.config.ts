import { createRequire } from "node:module";
import path from "node:path";

import { defineConfig } from "vite-plus";

// Next.js's own .env loader, resolved through `next` (which depends on it), so
// the overlay sees exactly what the site sees: process.env first, then
// .env.<mode>.local, .env.local, .env.<mode>, .env. Vite's loader would let
// the committed .env.production override a developer's .env.local.
const { loadEnvConfig } = createRequire(
  createRequire(import.meta.url).resolve("next/package.json"),
)("@next/env") as typeof import("@next/env");

/**
 * Builds the stream overlay (/overlay) on its own, without Next.js or React:
 * see src/overlay/main.ts for why. It runs after `next build` and writes into
 * the same static export, as out/overlay.html plus hashed files under
 * out/_overlay/ (cached forever, see public/_headers).
 *
 * The overlay shares lib/ code with the site, which reads its settings from
 * NEXT_PUBLIC_* variables; they are loaded by Next.js's own loader and
 * inlined the same way Next.js does.
 */
export default defineConfig(({ mode }) => {
  const root = import.meta.dirname;
  const { combinedEnv: env } = loadEnvConfig(root, mode !== "production", {
    info: () => {},
    error: console.error,
  });
  const define: Record<string, string> = {
    "process.env.NODE_ENV": JSON.stringify(
      mode === "production" ? "production" : "development",
    ),
  };
  for (const name of [
    "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN",
    "NEXT_PUBLIC_POSTHOG_HOST",
    "NEXT_PUBLIC_ROOMS_URL",
    "NEXT_PUBLIC_DEFAULT_DESIGN",
  ]) {
    define[`process.env.${name}`] = JSON.stringify(env[name] ?? "");
  }
  if (
    mode === "production" &&
    (!env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN || !env.NEXT_PUBLIC_POSTHOG_HOST)
  ) {
    throw new Error(
      "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN and NEXT_PUBLIC_POSTHOG_HOST must be set for a production build — see .env.example.",
    );
  }

  return {
    root: path.join(root, "src/overlay"),
    // Variables come from loadEnvConfig above, not from Vite's own loader.
    envDir: false,
    // The site's public/ is served by Next.js and copied by `next build`.
    publicDir: false,
    define,
    resolve: {
      alias: { "@": path.join(root, "src") },
    },
    // `npm run overlay:dev` (port 3001) fronts `npm run dev` (port 3000):
    // it serves /overlay itself and passes everything else to Next.js, so
    // the site opened on 3001 copies overlay links that work locally.
    plugins: [
      {
        name: "overlay-clean-url",
        configureServer(server) {
          server.middlewares.use((req, _res, next) => {
            if (req.url === "/overlay" || req.url?.startsWith("/overlay?")) {
              req.url = `/overlay.html${req.url.slice("/overlay".length)}`;
            }
            next();
          });
        },
      },
    ],
    server: {
      proxy: {
        "/_next/webpack-hmr": { target: "http://localhost:3000", ws: true },
        // Everything but the overlay page and Vite's own modules and client.
        "^/(?!overlay\\.html|main\\.ts|overlay\\.css|@|node_modules/|__vite|\\?token=)":
          { target: "http://localhost:3000" },
      },
    },
    build: {
      outDir: path.join(root, "out"),
      // Never wipe the export `next build` just wrote.
      emptyOutDir: false,
      // Next.js already owns /assets (public/assets) and /_next.
      assetsDir: "_overlay",
      rollupOptions: {
        input: path.join(root, "src/overlay/overlay.html"),
      },
    },
  };
});
