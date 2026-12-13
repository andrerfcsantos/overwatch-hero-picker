/**
 * The PostHog SDK, as an {@link AnalyticsSink}. Only `instrumentation-client`
 * imports this, through a dynamic import once the page has loaded and the
 * browser is idle, so the SDK never weighs on first load. The overlay pages
 * are not part of the site and never load it (see lib/analyticsBeacon).
 *
 * The slim build halves the SDK's share of JS, but it ships an empty
 * extension registry — anything not listed in `__extensionClasses` below is
 * simply never constructed, silently. Each bundle here is a loader stub; the
 * heavy payload (rrweb and friends) still arrives lazily from `api_host`.
 */
import posthog from "posthog-js/dist/module.slim";
import {
  AnalyticsExtensions,
  ErrorTrackingExtensions,
  SessionReplayExtensions,
} from "posthog-js/dist/extension-bundles";
import { readDesignChoice } from "@/lib/design";
import {
  type AnalyticsSink,
  designForPage,
  isStacklessThirdPartyException,
  scrubSecrets,
  settleView,
} from "@/lib/analytics";
import {
  keepingCurrentView,
  restorePreviousView,
  syncCurrentViewTime,
} from "@/lib/posthogPageview";

export function initPosthog(projectToken: string, host: string): AnalyticsSink {
  posthog.init(projectToken, {
    // Every interaction worth counting already has a typed event, so
    // autocapture only doubled them: each "Randomize Hero" click sent both a
    // `$autocapture` and a `hero_randomized`, and that pair alone was most of
    // the event quota. It also takes `$rageclick` with it, which fired almost
    // only on the Randomize button, where clicking fast is the point. Session
    // replay records clicks on its own and is unaffected.
    autocapture: false,
    // Web Vitals sent nearly two `$web_vitals` events per pageview, for
    // performance data nobody was reading. Only `web_vitals` is overridden:
    // replay's network timing still follows the project setting.
    capture_performance: { web_vitals: false },
    __extensionClasses: {
      // Session replay, plus the analytics family (heatmaps and the rest).
      // Without these the slim build captures pageviews and manual `capture`
      // calls only.
      ...SessionReplayExtensions,
      ...AnalyticsExtensions,
      // The pair `capture_exceptions` below needs to have any effect.
      ...ErrorTrackingExtensions,
    },
    // `host` is the first-party proxy (r.owheropicker.com), which ad blockers
    // do not recognize; `ui_host` still has to name the real PostHog app so the
    // toolbar and its links resolve.
    api_host: host,
    ui_host: "https://us.posthog.com",
    defaults: "2026-08-30",
    capture_exceptions: true,
    debug: process.env.NODE_ENV === "development",
    // Dev events are flagged as internal traffic, but recordings would still
    // count against the replay quota — so don't record localhost sessions.
    disable_session_recording: process.env.NODE_ENV === "development",
    before_send: (event) => {
      if (!event) return null;
      if (isStacklessThirdPartyException(event)) return null;
      if (!settleView(event)) {
        restorePreviousView(posthog, event);
        return null;
      }
      if (event.event === "$pageview") syncCurrentViewTime(posthog, event);
      scrubSecrets(event.properties);
      scrubSecrets(event.properties?.$set);
      scrubSecrets(event.properties?.$set_once);
      scrubSecrets(event.$set);
      scrubSecrets(event.$set_once);
      return event;
    },
  });
  // Registered before the SDK sends its first pageview, so every event of the
  // visit says which design it happened under. Anything the page registered
  // while the SDK was loading is replayed over this by setAnalyticsSink.
  // (registerPageDesign would only reach the SDK once the sink is set.)
  const { design, origin } = designForPage(
    window.location.pathname,
    window.location.search,
    readDesignChoice(),
  );
  posthog.register({ design, design_origin: origin });

  const capture: AnalyticsSink["capture"] = (
    event,
    properties,
    timestamp,
    leaving,
  ) => {
    // Any options object makes the SDK send that event on its own, skipping
    // its batching, so only queued events (which need their time) pass one.
    // A closing page may not finish an ordinary request: those go by beacon.
    if (!timestamp && !leaving) {
      posthog.capture(event, properties);
      return;
    }
    posthog.capture(event, properties, {
      ...(timestamp ? { timestamp } : {}),
      ...(leaving ? { transport: "sendBeacon" as const } : {}),
    });
  };

  return {
    capture,
    register: (properties) => posthog.register(properties),
    countsLandingView: true,
    replay: (calls) =>
      keepingCurrentView(posthog, () => {
        for (const { event, properties, timestamp } of calls) {
          capture(event, { ...properties }, timestamp);
        }
      }),
  };
}
