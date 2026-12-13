import { enableAnalytics, setAnalyticsSink } from "@/lib/analytics";
import { whenIdle } from "@/lib/idle";
import { isOverlayPath } from "@/lib/overlayPath";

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
// their own, SDK-free analytics (see lib/analyticsBeacon). A path under
// /overlay only reaches this app as its 404 page, for a mistyped link that
// may carry room keys, so analytics stays off there (see lib/overlayPath).
if (isOverlayPath(window.location.pathname)) {
  // Nothing to count.
} else if (projectToken && host) {
  // Events tracked meanwhile are queued, not lost, and handed on to the next
  // page if this one is left before the SDK has started.
  enableAnalytics();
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
