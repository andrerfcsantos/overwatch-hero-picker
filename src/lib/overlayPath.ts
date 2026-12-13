/**
 * The stream overlay's path, on its own so the code that runs ahead of every
 * page (instrumentation-client) can test for it without pulling in the share
 * codec and hero data that lib/overlay brings.
 */
import {
  ROOM_CONTROL_PARAM,
  ROOM_PUBLISH_PARAM,
  ROOM_VIEW_PARAM,
} from "@/lib/rooms/protocol";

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

/** The query params that carry a companion room's keys. */
const ROOM_KEY_PARAMS = [
  ROOM_PUBLISH_PARAM,
  ROOM_VIEW_PARAM,
  ROOM_CONTROL_PARAM,
];

/**
 * True where the URL may carry a companion room's keys: any path under
 * /overlay, and any URL with a room key in its query, which is what a
 * mistyped overlay or companion link (`/overaly/companion?view=…`) looks
 * like when it lands on the site's 404 page. The site's own pages never use
 * these params. Google Analytics sends the full URL and has no hook to
 * redact it, so it stays off wherever this is true.
 */
export function mayCarryRoomKeys(pathname: string, search: string): boolean {
  if (isOverlayPath(pathname)) return true;
  const params = new URLSearchParams(search);
  return ROOM_KEY_PARAMS.some((name) => params.has(name));
}
