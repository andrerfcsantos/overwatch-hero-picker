import { enableAnalytics, setAnalyticsSink } from "@/lib/analytics";
import { whenIdle } from "@/lib/idle";
import { beaconOptedOut } from "@/lib/analyticsBeacon";
import { mayCarryRoomKeys } from "@/lib/overlayPath";

const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;

/**
 * Waits for the page to finish loading, then for a moment the browser has to
 * spare (four seconds at most). The SDK is the largest script the site loads
 * (about 220 KB): on a slow connection, fetching it any earlier competes with
 * the fonts and the portrait the visitor came for.
 */
function afterLoadWhenIdle(start: () => void): void {
  const idle = () => whenIdle(start, { timeout: 4000, fallbackDelay: 1000 });
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}

// Production builds are guarded in next.config.ts. Anywhere else, a missing
// token just leaves analytics off, so a dev server runs without PostHog set up.
// The stream overlay and its companion are not pages of this app: they set up
// their own, SDK-free analytics (see lib/analyticsBeacon). Their links only
// reach this app as its 404 page, mistyped, and may carry room keys, so
// analytics stays off on any URL that might (see lib/overlayPath).
if (mayCarryRoomKeys(window.location.pathname, window.location.search)) {
  // Nothing to count. Nor may a page opened from here learn the keys from
  // its referrer and send them on: it gets the origin only.
  const policy = document.createElement("meta");
  policy.name = "referrer";
  policy.content = "strict-origin";
  document.head.append(policy);
} else if (projectToken && host) {
  // Events tracked meanwhile are queued, not lost, and handed on to the next
  // page if this one is left before the SDK has started.
  // A visitor who opted out has nothing kept for a later page either.
  enableAnalytics({ isOptedOut: () => optedOut(projectToken) });
  afterLoadWhenIdle(() => {
    void import("@/lib/posthog")
      .then(({ initPosthog }) =>
        setAnalyticsSink(initPosthog(projectToken, host)),
      )
      .catch(() => {
        // Blocked or offline: analytics stays queued and off.
      });
  });
} else if (process.env.NODE_ENV === "development") {
  console.info(
    "PostHog is off: set NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN and NEXT_PUBLIC_POSTHOG_HOST to enable it (see .env.example).",
  );
}

/** Whether the visitor opted out through the SDK, read as it keeps it. */
function optedOut(token: string): boolean {
  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    // Blocked: the cookie may still say.
  }
  return beaconOptedOut(token, storage, document.cookie);
}
