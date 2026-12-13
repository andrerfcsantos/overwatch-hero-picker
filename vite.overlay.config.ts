import path from "node:path";

import { defineConfig, loadEnv } from "vite-plus";

/**
 * Builds the stream overlay (/overlay) on its own, without Next.js or React:
 * see src/overlay/main.ts for why. It runs after `next build` and writes into
 * the same static export, as out/overlay.html plus hashed files under
 * out/_overlay/ (cached forever, see public/_headers).
 *
 * The overlay shares lib/ code with the site, which reads its settings from
 * NEXT_PUBLIC_* variables; they are loaded from the same .env files and
 * inlined the same way Next.js does.
 */
export default defineConfig(({ mode }) => {
  const root = import.meta.dirname;
  const env = loadEnv(mode, root, "NEXT_PUBLIC_");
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
    envDir: root,
    // The site's public/ is served by Next.js and copied by `next build`.
    publicDir: false,
    define,
    resolve: {
      alias: { "@": path.join(root, "src") },
    },
    server: {
      // `vp dev -c vite.overlay.config.ts` serves the overlay alone; the
      // site's fonts and images come from `next dev` on its usual port.
      proxy: { "/assets": "http://localhost:3000" },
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
