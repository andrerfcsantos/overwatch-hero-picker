import {
  enableAnalytics,
  registerPageDesign,
  setAnalyticsSink,
} from "@/lib/analytics";
import { createBeaconSink } from "@/lib/analyticsBeacon";

const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;

/**
 * OVERLAY_PATH in lib/overlay, written out: that module pulls in the share
 * codec and hero data, which this file runs ahead of on every page.
 */
const OVERLAY_PATH = "/overlay";

/** Runs `task` once the page is idle, but no later than `timeout` ms. */
function whenIdle(task: () => void, timeout: number): void {
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(task, { timeout });
  } else {
    setTimeout(task, 1);
  }
}

// Production builds are guarded in next.config.ts. Anywhere else, a missing
// token just leaves analytics off, so a dev server runs without PostHog set up.
if (projectToken && host) {
  const path = window.location.pathname;
  if (path === OVERLAY_PATH || path.startsWith(`${OVERLAY_PATH}/`)) {
    // The overlay and its companion stay open for hours beside a running
    // game, so they never load the SDK. See analyticsBeacon.
    setAnalyticsSink(createBeaconSink(projectToken, host));
    registerPageDesign();
  } else {
    // Events tracked meanwhile are queued, not lost.
    enableAnalytics();
    whenIdle(() => {
      void import("@/lib/posthog")
        .then(({ initPosthog }) =>
          setAnalyticsSink(initPosthog(projectToken, host)),
        )
        .catch(() => {
          // Blocked or offline: analytics stays queued and off.
        });
    }, 3000);
  }
} else if (process.env.NODE_ENV === "development") {
  console.info(
    "PostHog is off: set NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN and NEXT_PUBLIC_POSTHOG_HOST to enable it (see .env.example).",
  );
}
