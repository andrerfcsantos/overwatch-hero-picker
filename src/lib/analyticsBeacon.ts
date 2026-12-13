/**
 * A few hundred bytes of PostHog for the stream overlay and its companion.
 *
 * Those pages run for hours inside OBS (or on a screen beside the game), and
 * the full SDK kept timers, listeners and remote extensions alive there: a
 * streamer reported Overwatch dropping frames until they removed the overlay.
 * They only send a handful of typed events, so each one is posted on its own
 * with `sendBeacon` and nothing stays running afterwards. No pageviews, no
 * session replay, no exception capture, no person profiles.
 */
import { type AnalyticsSink, scrubSecrets } from "@/lib/analytics";

/** This page's own id, kept so a streamer's overlay counts as one visitor. */
export const BEACON_ID_STORAGE_KEY = "overlayAnalyticsId";

type BeaconStorage = Pick<Storage, "getItem" | "setItem">;

export interface BeaconEnvironment {
  storage: BeaconStorage | null;
  location: Pick<Location, "origin" | "host" | "pathname">;
  /** Reads document.cookie, where the SDK can keep a visitor's opt-out. */
  cookie: () => string;
  /** Posts one body; true when the browser took it. */
  send: (url: string, body: string) => boolean;
  randomId: () => string;
}

function randomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  // PostHog wants a UUID; this is a v4 one without crypto.randomUUID, which
  // insecure contexts lack.
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (+c ^ ((Math.random() * 16) >> (+c / 4))).toString(16),
  );
}

function browserStorage(): BeaconStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function send(url: string, body: string): boolean {
  // text/plain keeps it a simple request: no CORS preflight, like the SDK.
  const blob = new Blob([body], { type: "text/plain" });
  try {
    if (navigator.sendBeacon?.(url, blob)) return true;
  } catch {
    // Fall through to fetch.
  }
  try {
    void fetch(url, {
      method: "POST",
      body: blob,
      keepalive: true,
      credentials: "omit",
    }).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

function documentCookie(): string {
  try {
    return document.cookie;
  } catch {
    return "";
  }
}

function defaultEnvironment(): BeaconEnvironment {
  return {
    storage: browserStorage(),
    location: window.location,
    cookie: documentCookie,
    send,
    randomId,
  };
}

/** Values posthog-js reads as "opted out" (it stores 0, as JSON). */
const OPTED_OUT = new Set(["0", "false", "no", "n", "denied"]);

function optOutValue(raw: string | null | undefined): boolean {
  if (raw == null) return false;
  let value: unknown = raw;
  try {
    value = JSON.parse(decodeURIComponent(raw));
  } catch {
    // A bare string.
  }
  return OPTED_OUT.has(String(value).toLowerCase());
}

/**
 * Whether the visitor opted out of capturing through the full SDK, which
 * keeps the choice under `__ph_opt_in_out_<token>` in localStorage or a
 * cookie. The beacon honours it the same way.
 */
export function beaconOptedOut(
  projectToken: string,
  storage: BeaconStorage | null,
  cookie: string,
): boolean {
  const key = `__ph_opt_in_out_${projectToken}`;
  try {
    if (optOutValue(storage?.getItem(key))) return true;
  } catch {
    // Storage blocked; check the cookie.
  }
  for (const part of cookie.split(";")) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq).trim() === key) {
      return optOutValue(part.slice(eq + 1).trim());
    }
  }
  return false;
}

/**
 * The visitor id: our own, else the one the full SDK left behind when these
 * pages still ran it (so existing overlays are not counted twice), else new.
 */
export function beaconDistinctId(
  projectToken: string,
  storage: BeaconStorage | null,
  newId: () => string,
): string {
  try {
    const own = storage?.getItem(BEACON_ID_STORAGE_KEY);
    if (own) return own;
  } catch {
    // Storage blocked; the id just lasts for this load.
  }
  let id: string | null = null;
  try {
    const sdk = storage?.getItem(`ph_${projectToken}_posthog`);
    const parsed: unknown = sdk ? JSON.parse(sdk) : null;
    if (
      parsed &&
      typeof parsed === "object" &&
      "distinct_id" in parsed &&
      typeof parsed.distinct_id === "string" &&
      parsed.distinct_id
    ) {
      id = parsed.distinct_id;
    }
  } catch {
    // Unreadable SDK state; start fresh.
  }
  id ??= newId();
  try {
    storage?.setItem(BEACON_ID_STORAGE_KEY, id);
  } catch {
    // As above.
  }
  return id;
}

export function createBeaconSink(
  projectToken: string,
  host: string,
  env: BeaconEnvironment = defaultEnvironment(),
): AnalyticsSink {
  // Read again before every event, as the SDK does: the visitor can opt out
  // in another tab while a companion stays open for hours.
  const optedOut = () =>
    beaconOptedOut(projectToken, env.storage, env.cookie());
  // Made on the first event sent, so an opted-out visitor never gets one.
  let distinctId: string | null = null;
  const url = `${host.replace(/\/+$/, "")}/e/`;
  let superProperties: Record<string, unknown> = {};

  return {
    register(properties) {
      superProperties = { ...superProperties, ...properties };
    },
    capture(event, properties, timestamp) {
      // No id is stored and nothing is sent.
      if (optedOut()) return;
      distinctId ??= beaconDistinctId(projectToken, env.storage, env.randomId);
      const merged: Record<string, unknown> = {
        ...superProperties,
        ...properties,
        token: projectToken,
        distinct_id: distinctId,
        // Without the query: every parameter these pages take is either a
        // secret or already an event property (the design).
        $current_url: `${env.location.origin}${env.location.pathname}`,
        $host: env.location.host,
        $pathname: env.location.pathname,
        $lib: "web-beacon",
        $process_person_profile: false,
      };
      scrubSecrets(merged);
      env.send(
        url,
        JSON.stringify({
          event,
          properties: merged,
          timestamp: (timestamp ?? new Date()).toISOString(),
          uuid: env.randomId(),
        }),
      );
    },
  };
}
