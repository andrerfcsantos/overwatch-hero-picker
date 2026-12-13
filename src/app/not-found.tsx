import type { Metadata } from "next";

/**
 * Next's own 404 page, as before, with one change: pages opened from it get
 * only the origin as referrer. It is what a mistyped overlay or companion
 * link lands on, and those links carry room keys, which a page opened from
 * here would otherwise receive in full and could send on with its analytics.
 * Set in the static HTML, so it holds before any script has run.
 */
export const metadata: Metadata = { referrer: "strict-origin" };

export { default } from "next/dist/client/components/builtin/not-found";
