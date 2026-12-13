/**
 * The stream overlay's path, on its own so the code that runs ahead of every
 * page (instrumentation-client) can test for it without pulling in the share
 * codec and hero data that lib/overlay brings.
 */
export const OVERLAY_PATH = "/overlay";

/**
 * True for the overlay, its companion, and any other path under /overlay.
 * Those two pages are built apart from the site (vite.overlay.config.ts), so
 * the site itself only ever sees such a path on its 404 page, for a mistyped
 * or truncated link, or on `next dev` alone. Their links carry room keys and
 * share payloads, so there the site loads no analytics and no providers.
 */
export function isOverlayPath(pathname: string): boolean {
  return pathname === OVERLAY_PATH || pathname.startsWith(`${OVERLAY_PATH}/`);
}
