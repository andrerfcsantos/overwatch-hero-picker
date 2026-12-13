import { createRequire } from "node:module";
import path from "node:path";

import { type Plugin, defineConfig } from "vite-plus";

// Next.js's own .env loader, resolved through `next` (which depends on it), so
// the overlay sees exactly what the site sees: process.env first, then
// .env.<mode>.local, .env.local, .env.<mode>, .env. Vite's loader would let
// the committed .env.production override a developer's .env.local.
const { loadEnvConfig } = createRequire(
  createRequire(import.meta.url).resolve("next/package.json"),
)("@next/env") as typeof import("@next/env");

/**
 * The pages built here, by the name `OVERLAY_PAGE` gives them: each source
 * page under src/overlay, and where it lands in the export (its URL, as
 * Workers serves `/overlay/companion` from overlay/companion.html).
 */
const PAGES = {
  overlay: { source: "overlay.html", output: "overlay.html" },
  companion: { source: "companion.html", output: "overlay/companion.html" },
} as const;

type PageName = keyof typeof PAGES;

function isPageName(value: string | undefined): value is PageName {
  return value !== undefined && Object.hasOwn(PAGES, value);
}

/**
 * Replaces the page's `<link rel="stylesheet">` and `<script src>` to the
 * built CSS and JS with the same code inline, drops those files from the
 * output, and writes the page where its URL expects it.
 *
 * OBS's "Refresh cache of current page" reloads the overlay bypassing every
 * cache, on every roll: with its CSS and JS in the HTML, that is one request
 * before the portrait instead of three. The companion is opened once and then
 * left for hours, on a phone more often than not, where a round trip costs
 * the most. Both are small (about 10 KB gzipped of JS each), and nothing else
 * shares their files, so caching them apart bought little.
 *
 * Each page is built on its own (see `overlay:build` in package.json), so it
 * has exactly one JS chunk, with no imports of chunks shared with the other.
 */
function inlinePage(page: PageName): Plugin {
  let base = "/";
  const inlined = new Set<string>();

  const source = (asset: { source: string | Uint8Array }) =>
    typeof asset.source === "string"
      ? asset.source
      : new TextDecoder().decode(asset.source);

  return {
    name: "heropickers:inline-overlay-page",
    apply: "build",
    // After Vite's own HTML plugin, which injects the tags this replaces.
    enforce: "post",
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const bundle = ctx.bundle;
        if (!bundle) return;
        const fileFor = (tag: string, attribute: string) => {
          const url = new RegExp(`\\b${attribute}="([^"]+)"`).exec(tag)?.[1];
          return url?.startsWith(base) ? url.slice(base.length) : undefined;
        };

        const withCss = html.replace(
          /<link\b[^>]*\brel="stylesheet"[^>]*>/g,
          (tag) => {
            const fileName = fileFor(tag, "href");
            const asset = fileName ? bundle[fileName] : undefined;
            if (!fileName || asset?.type !== "asset") return tag;
            const css = source(asset);
            // Once inlined, a relative url() resolves against the page
            // instead of the CSS file. The fonts are absolute /assets/ paths.
            const relative = /url\(\s*(?![\s"']*(?:\/|data:|[a-z]+:|#))/i.exec(
              css,
            );
            if (relative) {
              throw new Error(
                `inline-overlay-page: ${fileName} has a relative url(), which would break once inlined into ${ctx.filename}`,
              );
            }
            if (/<\/style/i.test(css)) {
              throw new Error(
                `inline-overlay-page: ${fileName} contains "</style"`,
              );
            }
            inlined.add(fileName);
            return `<style>${css}</style>`;
          },
        );

        return withCss.replace(
          /<script\b[^>]*\bsrc="[^"]+"[^>]*><\/script>/g,
          (tag) => {
            const fileName = fileFor(tag, "src");
            const chunk = fileName ? bundle[fileName] : undefined;
            if (!fileName || chunk?.type !== "chunk") return tag;
            if (chunk.imports.length > 0 || chunk.dynamicImports.length > 0) {
              throw new Error(
                `inline-overlay-page: ${fileName} imports other chunks, which an inline script could not resolve`,
              );
            }
            // The HTML parser would end the script early at "</script", and
            // treats "<!--" and "<script" in one as markup of its own.
            if (/<\/script|<!--|<script/i.test(chunk.code)) {
              throw new Error(
                `inline-overlay-page: ${fileName} contains "</script", "<!--" or "<script"`,
              );
            }
            inlined.add(fileName);
            return `<script type="module">${chunk.code}</script>`;
          },
        );
      },
    },
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        for (const fileName of inlined) delete bundle[fileName];
        const { source: from, output } = PAGES[page];
        if (from === output) return;
        const html = bundle[from];
        if (html?.type !== "asset") {
          throw new Error(`inline-overlay-page: ${from} was not built`);
        }
        delete bundle[from];
        this.emitFile({
          type: "asset",
          fileName: output,
          source: source(html),
        });
      },
    },
  };
}

/**
 * Builds the stream overlay (/overlay) and its companion (/overlay/companion)
 * on their own, without Next.js or React: see src/overlay/main.ts and
 * src/overlay/companion.ts for why. They are built after `next build` and
 * written into the same static export, one page per run: `OVERLAY_PAGE`
 * names it (the overlay when unset), and `npm run overlay:build` runs both.
 * Each is a single HTML file with its CSS and JS inline (see inlinePage).
 *
 * The overlay shares lib/ code with the site, which reads its settings from
 * NEXT_PUBLIC_* variables; they are loaded by Next.js's own loader and
 * inlined the same way Next.js does.
 */
export default defineConfig(({ mode }) => {
  const root = import.meta.dirname;
  const pageName = process.env.OVERLAY_PAGE ?? "overlay";
  if (!isPageName(pageName)) {
    throw new Error(
      `OVERLAY_PAGE must be one of ${Object.keys(PAGES).join(", ")}, not "${pageName}".`,
    );
  }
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
    // it serves both pages itself, whatever OVERLAY_PAGE says, and passes
    // everything else to Next.js, so the site opened on 3001 copies overlay
    // and companion links that work locally.
    plugins: [
      {
        name: "overlay-clean-url",
        configureServer(server) {
          server.middlewares.use((req, _res, next) => {
            for (const { source, output } of Object.values(PAGES)) {
              const url = `/${output.replace(/\.html$/, "")}`;
              if (req.url === url || req.url?.startsWith(`${url}?`)) {
                req.url = `/${source}${req.url.slice(url.length)}`;
                break;
              }
            }
            next();
          });
        },
      },
      inlinePage(pageName),
    ],
    server: {
      proxy: {
        "/_next/webpack-hmr": { target: "http://localhost:3000", ws: true },
        // Everything but the two pages, their own scripts and styles (at the
        // root, where no site URL is), and Vite's own modules and client.
        "^/(?!(?:overlay|companion)\\.html|[\\w.-]+\\.(?:ts|css)(?:[?#]|$)|@|node_modules/|__vite|\\?token=)":
          { target: "http://localhost:3000" },
      },
    },
    build: {
      outDir: path.join(root, "out"),
      // Never wipe the export `next build` just wrote.
      emptyOutDir: false,
      // Next.js already owns /assets (public/assets) and /_next. Nothing
      // lands here today (CSS and JS are inlined), but a file the pages ever
      // import, an image say, would.
      assetsDir: "_overlay",
      // One chunk per page, with nothing to preload.
      modulePreload: false,
      rollupOptions: {
        input: path.join(root, "src/overlay", PAGES[pageName].source),
      },
    },
  };
});
