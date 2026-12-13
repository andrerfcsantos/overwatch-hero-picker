/**
 * The site's analytics schema, and the only way components send events.
 *
 * Components call {@link track} with an event from {@link EventMap}, so the
 * whole schema lives here and a typo or a stray property is a compile error.
 * When analytics is off (the env vars are absent) every call is a silent
 * no-op.
 *
 * This module never imports the PostHog SDK, so importing it costs nothing.
 * Events go to a {@link AnalyticsSink}: the SDK (`./posthog`), loaded after
 * the page is interactive so its ~220 KB stay off the critical path, or on
 * the stream overlay pages a tiny beacon (`./analyticsBeacon`), because those
 * run for hours inside OBS next to a game and must not keep the SDK's timers
 * and extensions alive there. Events tracked before the sink is ready are
 * queued and sent, with their original time, once it is.
 */
import type { CaptureResult } from "posthog-js/dist/module.slim";
import { HeroRole } from "@/types/hero";
import {
  type Design,
  type DesignChoice,
  LINK_DESIGN_PATHS,
  overlayDesignFromSearch,
  readDesignChoice,
} from "@/lib/design";
import type { OverlaySize } from "@/lib/overlay";

/** One value per share surface, so the funnel can tell them apart. */
export type ShareType =
  | "hero_result"
  | "picker_preset"
  | "squad_result"
  | "squad_preset"
  | "preset";

export type ShareSource =
  | "picker"
  | "squad"
  | "shared_hero"
  | "shared_squad"
  | "preset_bar"
  | "manage_page";

export type PresetKind = "builtin" | "custom";

/**
 * How the design on an event came about: the build's default, the visitor's
 * own switch, or (on the stream overlay) the link it was opened with.
 */
export type DesignOrigin = "default" | "chosen" | "link";

/** Which control a visitor used to change design. */
export type DesignSwitchSource = "classic_notice" | "nav";

interface HeroPoolProps {
  pool_size: number;
  /** Every key in the pool, so exclusions are queryable per hero. */
  pool_hero_keys: string[];
  pool_tank: number;
  pool_damage: number;
  pool_support: number;
}

/** The full pool composition, attached to each roll instead of per-toggle events. */
export function heroPoolProps(
  pool: readonly { key: string; role: HeroRole }[],
): HeroPoolProps {
  return {
    pool_size: pool.length,
    pool_hero_keys: pool.map((hero) => hero.key),
    pool_tank: pool.filter((hero) => hero.role === "TANK").length,
    pool_damage: pool.filter((hero) => hero.role === "DAMAGE").length,
    pool_support: pool.filter((hero) => hero.role === "SUPPORT").length,
  };
}

type EventMap = {
  hero_randomized: {
    source: "picker" | "shared_result" | "overlay";
    /** Overlay only: what asked for the roll. */
    trigger?: "obs_load" | "obs_hidden" | "keyboard" | "remote";
    hero_key: string;
    hero_role: HeroRole;
    non_repeating: boolean;
    perks_enabled: boolean;
  } & HeroPoolProps;
  perks_randomized: {
    source: "picker" | "shared_result";
    hero_key: string;
    hero_role: HeroRole;
  };
  squad_randomized: {
    source: "generator" | "shared_result";
    squad_size: number;
    force_122: boolean;
    force_222: boolean;
    perks_enabled: boolean;
    filtered_slot_count: number;
  };
  squad_slot_rerolled: {
    source: "generator" | "shared_result";
    squad_size: number;
    slot_index: number;
    perks_enabled: boolean;
  };
  squad_size_changed: { squad_size: number };
  squad_option_changed: {
    option: "force_122" | "force_222" | "randomize_perks";
    enabled: boolean;
  };
  squad_copied_as_text: { squad_size: number; perks_enabled: boolean };
  squad_slot_filters_changed: {
    action: "edit" | "reset" | "reset_all";
    /** Null for reset_all, which touches every slot. */
    slot_index: number | null;
    disabled_count: number;
  };
  hero_filters_changed: {
    action:
      | "select_all"
      | "unselect_all"
      | "select_role"
      | "unselect_role"
      | "select_only_role";
    role?: HeroRole;
  };
  picker_option_changed: {
    option: "show_portrait" | "randomize_perks" | "non_repeating";
    enabled: boolean;
  };
  share_link_copied: {
    share_type: ShareType;
    source: ShareSource;
    /** "fallback" means the clipboard failed and the link was shown instead. */
    method: "clipboard" | "fallback";
  };
  shared_link_opened: {
    share_type: ShareType | "unknown";
    valid: boolean;
    invalid_reason?: string;
  };
  shared_preset_undone: { share_type: "picker_preset" | "squad_preset" };
  shared_preset_dismissed: { share_type: "picker_preset" | "squad_preset" };
  preset_applied: {
    preset_kind: PresetKind;
    /** Stable id for built-ins; custom names stay private. */
    builtin_id?: string;
    hero_count: number;
    source: "chip" | "keyboard" | "manage_page";
  };
  preset_created: {
    hero_count: number;
    /** Saved from the heroes selected, or started empty in the manager. */
    source: "selection" | "blank";
  };
  preset_updated: { preset_kind: PresetKind; hero_count: number };
  preset_deleted: { preset_kind: PresetKind };
  preset_managed: {
    action:
      | "renamed"
      | "duplicated"
      | "moved"
      | "reverted"
      | "unselected"
      | "restored_defaults"
      | "heroes_edited"
      | "delete_undone";
  };
  keyboard_shortcut_used: { key: string };
  /**
   * A visitor moved between the classic and the new design. Every event also
   * carries the `design` it happened under (see {@link registerDesign}), so
   * this one is for the moment of switching: who tries the new design, from
   * which control, and who goes back.
   */
  design_switched: {
    from: Design;
    to: Design;
    source: DesignSwitchSource;
  };
  /** The notice that the classic design is going away was closed. */
  design_classic_notice_dismissed: Record<string, never>;
  /**
   * A design banner's feedback link led to Discord. The registered `design`
   * and `design_origin` tell which banner it was: the classic design's
   * notice, or the new design's for those who chose it or got it by default.
   */
  design_feedback_clicked: Record<string, never>;
  /** The banner asking for feedback on the new design was closed. */
  design_feedback_dismissed: Record<string, never>;
  overlay_setup_opened: {
    /** "link" means it opened by itself, from a link that named it. */
    via: "button" | "link";
  };
  overlay_link_copied: {
    /** "fallback" means the clipboard failed and the link was selected instead. */
    method: "clipboard" | "fallback";
    hero_count: number;
    size: OverlaySize;
    /** Whether the copied link publishes to a companion room. */
    companion: boolean;
    /** The card design the link asks for. */
    card_design: Design;
    /** Whether the streamer chose to keep perks off the card. */
    perks_hidden: boolean;
  };
  overlay_link_opened: {
    hero_count: number;
    size: OverlaySize;
    card_design: Design;
  };
  /**
   * A hidden link or QR code in the new design's overlay setup was shown.
   * Copying works without it, so this says how often hiding gets in the way.
   */
  overlay_secret_revealed: {
    secret: "overlay_link" | "companion_link" | "companion_qr" | "roll_link";
  };
  /** Someone opened a shared roll and asked to see what it was. */
  shared_result_revealed: { share_type: "hero_result" | "squad_result" };
  overlay_companion_toggled: { enabled: boolean };
  /** The streamer chose whether the overlay's card shows perks. */
  overlay_perks_toggled: { hidden: boolean };
  /** A way of rolling was picked in the overlay setup, to read its steps. */
  overlay_roll_method_viewed: {
    method: "refresh" | "toggle" | "companion" | "link";
  };
  /** The link a Stream Deck or macro requests to roll a new hero. */
  roll_link_copied: { method: "clipboard" | "fallback" };
  /** The companion page's button asked the overlay for a new hero. */
  companion_roll_requested: Record<string, never>;
  companion_link_copied: { method: "clipboard" | "fallback" };
  companion_link_opened: Record<string, never>;
  companion_link_reset: Record<string, never>;
  companion_opened: {
    /** False when the link's view id is missing or malformed. */
    valid: boolean;
    /** Whether the link can also ask the overlay for a new hero. */
    can_roll: boolean;
  };
  overlay_opened: {
    /** False when the link's filters could not be decoded. */
    valid: boolean;
    /** Whether the page is running inside an OBS browser source. */
    in_obs: boolean;
    has_key: boolean;
    /** Whether the link publishes to a companion room. */
    has_room: boolean;
    /** A preset id, or "custom" for a numeric `size` param. */
    size: OverlaySize | "custom";
  };
};

/** Where events end up. Both implementations live in their own modules. */
export interface AnalyticsSink {
  capture(
    event: string,
    properties: Record<string, unknown>,
    /** When it happened, for an event that waited in the queue. */
    timestamp?: Date,
    /** The page is going away: send it in a way that outlives the page. */
    leaving?: boolean,
  ): void;
  /** Properties stamped on every later event, pageviews included. */
  register(properties: Record<string, unknown>): void;
  /**
   * True for the SDK, which counts the page it starts on with a `$pageview`
   * of its own, a moment after it starts (see {@link settleView}).
   */
  countsLandingView?: boolean;
  /**
   * Sends events from another document of the visit without taking them for
   * this page's own: the SDK ties every event to the last `$pageview` it
   * sent, and a replayed one would otherwise become the page's current view.
   * Without it, each is captured in turn.
   */
  replay?(calls: readonly ReplayedEvent[]): void;
}

/** An event another document of the visit left to be sent. */
export interface ReplayedEvent {
  event: string;
  properties: Record<string, unknown>;
  timestamp: Date;
}

/** True once analytics is configured for this page, even before the sink loads. */
let enabled = false;
let sink: AnalyticsSink | null = null;
/** Super properties set before the sink was ready, replayed onto it. */
let registered: Record<string, unknown> = {};

/** An event held until the sink is ready, or handed to the next page. */
interface QueuedEvent {
  event: string;
  properties: Record<string, unknown>;
  timestamp: Date;
  /** Set on a page's own view, to know it again after a back/forward. */
  ownView?: string;
}

/**
 * Events tracked before the sink was ready, each with the super properties
 * that applied when it happened (the design can change before the sink loads,
 * and the sink only learns the latest) and the page it happened on.
 */
const queue: QueuedEvent[] = [];
/**
 * A page that never gets its sink (the SDK failed to load, say) must not grow
 * the queue forever. A visit's first moments rarely send more than a handful.
 */
const MAX_QUEUED_EVENTS = 100;

/** Where events still queued when a page goes away wait for the next one. */
const HANDOFF_KEY = "analyticsHandoff";
/**
 * The title a handed-off view was seen under. PostHog stamps a pageview with
 * the document's title as it sends it, which by then is another page's; the
 * SDK's `before_send` puts this one back (see {@link settleView}).
 */
const QUEUED_TITLE = "__queued_title";
/**
 * The view of the route the visitor is on, held in the queue with everything
 * else, in order. The SDK counts the page it starts on itself, so when it
 * arrives on the same route this one is left to it; views of routes left
 * before then stay queued, and are sent (see {@link notePageview}).
 */
let currentView: QueuedEvent | null = null;
/** This page load, to tell its own views from ones handed to it. */
let pageId = "";
let watchingForHandoff = false;
/** Whether the visitor opted out of analytics, as of now. */
let optedOut: () => boolean = () => false;
/**
 * While the SDK has started but not yet sent the view it counts itself:
 * sends what is queued after that view and makes the sink ready, by beacon
 * when the page is going away. Until then events stay queued, so the SDK
 * ties them to that view and not to the route before it.
 */
let finishWaiting: ((leaving?: boolean) => void) | null = null;
/** Told when the SDK sends a `$pageview` of its own (not a queued one). */
let onSdkPageview: (() => void) | null = null;
/**
 * When the view left to the SDK happened. PostHog stamps its own view with
 * the time it sends it, which can be after events queued on the page.
 */
let viewLeftToSdkAt: Date | null = null;
/**
 * Set when the view left to the SDK was sent on its behalf, the page going
 * away first: the SDK's own view of the page, should it still come, would
 * count it twice.
 */
let sdkViewAlreadySent = false;
/** How long after the page is visible to stop waiting for the SDK's view. */
const SDK_VIEW_WAIT_MS = 1000;

/**
 * The page an event happened on. PostHog reads the URL when an event is
 * sent, so an event queued on one route and sent after a move to another, or
 * from the next page of the visit, would be counted on that one instead; the
 * SDK lets the event's own properties win. Share payloads and room keys in it
 * are redacted on the way out.
 */
function pageContext(): Record<string, unknown> {
  if (typeof window === "undefined") return {};
  const { href, host, pathname } = window.location;
  return { $current_url: href, $host: host, $pathname: pathname };
}

/** A view of the route the visitor is on now, held for the sink. */
function heldView(): QueuedEvent {
  return {
    event: "$pageview",
    properties: {
      ...pageContext(),
      ...registered,
      [QUEUED_TITLE]: document.title,
    },
    timestamp: new Date(),
    ownView: pageId,
  };
}

/** Keeps the newest {@link MAX_QUEUED_EVENTS}. */
function trimQueue(): void {
  queue.splice(0, Math.max(0, queue.length - MAX_QUEUED_EVENTS));
}

/**
 * Turns analytics on for this page. Events tracked from now on are queued
 * until {@link setAnalyticsSink} hands over where they go, and if the page
 * goes away first they wait for the next page of the visit in this tab,
 * along with the views of this page, instead of going uncounted. While
 * `isOptedOut` says the visitor opted out, nothing is queued or kept.
 */
export function enableAnalytics({
  isOptedOut,
}: { isOptedOut?: () => boolean } = {}): void {
  enabled = true;
  if (typeof window === "undefined" || watchingForHandoff || sink) return;
  watchingForHandoff = true;
  if (isOptedOut) optedOut = isOptedOut;
  pageId = Math.random().toString(36).slice(2);
  // What earlier pages could not send goes first, then this page's view.
  const inherited = takeHandoff();
  // Opted out, nothing is held at all: should the visitor opt back in before
  // the SDK starts, it counts the page itself.
  if (!optedOut()) {
    queue.unshift(...inherited);
    currentView = heldView();
    queue.push(currentView);
    trimQueue();
  }
  window.addEventListener("pagehide", handOff);
  window.addEventListener("pageshow", takeBackHandoff);
}

/**
 * Holds a view of a route the visitor moved to before the SDK started: the
 * SDK only watches route changes once it is running, so the route left would
 * otherwise go uncounted. Call it on each route change; a repeat is ignored.
 * Returns a way to give the view the new route's title, which the router sets
 * a little after the change, or null when nothing was held.
 */
export function notePageview(): ((title: string) => void) | null {
  if (!enabled || sink || finishWaiting || !watchingForHandoff) return null;
  if (optedOut()) return null;
  if (currentView?.properties.$pathname === window.location.pathname) {
    return null;
  }
  if (queue.length >= MAX_QUEUED_EVENTS) return null;
  const view = heldView();
  queue.push(view);
  currentView = view;
  return (title) => {
    view.properties[QUEUED_TITLE] = title;
  };
}

/** Sends queued events to `to`, in order, each with the time it happened. */
function flush(
  to: AnalyticsSink,
  calls: readonly QueuedEvent[],
  leaving = false,
): void {
  for (const { event, properties, timestamp } of calls) {
    to.capture(event, { ...properties }, timestamp, leaving);
  }
}

/** Sends everything queued so far, then every later event, to `next`. */
export function setAnalyticsSink(next: AnalyticsSink): void {
  enabled = true;
  if (Object.keys(registered).length > 0) next.register(registered);
  // The SDK counts the route it starts on itself. If the visitor is still on
  // the route the last view was held for, that view is left to it, and what
  // happened since waits for it, so the SDK ties those events to it. Views
  // of routes left before then, and their events, go now, in order.
  const own =
    next.countsLandingView &&
    currentView &&
    currentView.properties.$pathname === pageContext().$pathname
      ? queue.indexOf(currentView)
      : -1;
  currentView = null;
  if (own === -1) {
    sink = next;
    flush(next, queue.splice(0));
    return;
  }
  const leftToSdk = queue[own];
  viewLeftToSdkAt = leftToSdk.timestamp;
  flush(next, queue.splice(0, own + 1).slice(0, own));
  const registeredAtStart = registered;
  finishWaiting = (leaving = false) => {
    finishWaiting = null;
    onSdkPageview = null;
    viewLeftToSdkAt = null;
    sink = next;
    // A design switched to while waiting: the queued events carry it, but
    // the SDK must learn it for the events from here on.
    if (registered !== registeredAtStart) next.register(registered);
    // Leaving before the SDK sent its view (it waits for the page to be
    // visible, so a tab hidden while the SDK started never sends one): the
    // view goes first, as the events on it happened there. Should the page
    // come back from the back/forward cache, the SDK's own view of it is
    // then dropped (see settleView).
    if (leaving) {
      flush(next, [leftToSdk], true);
      sdkViewAlreadySent = true;
    }
    flush(next, queue.splice(0), leaving);
  };
  // After the capture that sent it has finished, so these follow it.
  onSdkPageview = () => queueMicrotask(() => finishWaiting?.());
  // Should it never come (PostHog sends none to a visitor it takes for a bot,
  // or who opted out), a moment after the page is visible is long enough.
  whenVisible(() => setTimeout(() => finishWaiting?.(), SDK_VIEW_WAIT_MS));
}

/** Runs `task` once the page is visible, which is when PostHog counts it. */
function whenVisible(task: () => void): void {
  if (
    typeof document === "undefined" ||
    document.visibilityState === "visible"
  ) {
    task();
    return;
  }
  const check = () => {
    if (document.visibilityState !== "visible") return;
    document.removeEventListener("visibilitychange", check);
    task();
  };
  document.addEventListener("visibilitychange", check);
}

/**
 * Leaves this page's queued events and views for the next page of the visit
 * in this tab: the visitor is leaving before the SDK has started.
 */
function handOff(): void {
  // Started and only waiting on its own view: the SDK takes the events now.
  if (finishWaiting) {
    finishWaiting(true);
    return;
  }
  if (sink || !enabled) return;
  const calls = queue.splice(0).map((call) =>
    // This page's views, stamped with the design as it is now if they were
    // held before it was known, as the SDK would have counted them.
    call.ownView === pageId
      ? { ...call, properties: { ...registered, ...call.properties } }
      : call,
  );
  currentView = null;
  if (optedOut()) {
    // Not kept for a later page, nor anything an earlier one left.
    takeHandoff();
    return;
  }
  if (calls.length === 0) return;
  for (const call of calls) scrubSecrets(call.properties);
  try {
    sessionStorage.setItem(
      HANDOFF_KEY,
      JSON.stringify([...readHandoff(), ...calls].slice(-MAX_QUEUED_EVENTS)),
    );
  } catch {
    // Storage full or blocked: these events go uncounted.
  }
}

/**
 * A page restored from the back/forward cache takes back whatever the page
 * it went to has not sent, in order: its own view of the route it shows is
 * held again until its sink arrives, and the rest is queued. With the sink
 * already there, it is sent as another document's, so the events this page
 * sends next are still tied to its own view.
 */
function takeBackHandoff(event: PageTransitionEvent): void {
  if (!event.persisted) return;
  const calls = takeHandoff();
  if (optedOut()) return;
  if (sink) {
    if (calls.length === 0) return;
    if (sink.replay) sink.replay(calls);
    else flush(sink, calls);
    return;
  }
  queue.unshift(...calls);
  currentView =
    calls.findLast(
      (call) =>
        call.ownView === pageId &&
        call.event === "$pageview" &&
        call.properties.$pathname === window.location.pathname,
    ) ?? null;
  trimQueue();
}

/** Takes what an earlier page left, emptying the slot so it is sent once. */
function takeHandoff(): QueuedEvent[] {
  const calls = readHandoff();
  try {
    sessionStorage.removeItem(HANDOFF_KEY);
  } catch {
    // Nothing to take.
  }
  return calls;
}

function readHandoff(): QueuedEvent[] {
  try {
    const raw = sessionStorage.getItem(HANDOFF_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((call: unknown): QueuedEvent[] => {
      if (typeof call !== "object" || call === null) return [];
      const { event, properties, timestamp, ownView } = call as Record<
        string,
        unknown
      >;
      const at = new Date(typeof timestamp === "string" ? timestamp : NaN);
      if (typeof event !== "string" || Number.isNaN(at.getTime())) return [];
      if (typeof properties !== "object" || properties === null) return [];
      return [
        {
          event,
          properties: properties as Record<string, unknown>,
          timestamp: at,
          ...(typeof ownView === "string" ? { ownView } : {}),
        },
      ];
    });
  } catch {
    return [];
  }
}

/**
 * For the SDK's `before_send`. Puts back the title a queued view was seen
 * under, over the one PostHog stamps on it as it is sent. The SDK's own view
 * of the page it started on is dated to when the visitor arrived, and lets
 * the events queued after it go. False for an event to drop: the SDK's own
 * view of a page whose view was already sent for it.
 */
export function settleView(event: CaptureResult): boolean {
  const { properties } = event;
  if (properties && QUEUED_TITLE in properties) {
    properties.title = properties[QUEUED_TITLE];
    delete properties[QUEUED_TITLE];
  } else if (event.event === "$pageview" && sdkViewAlreadySent) {
    sdkViewAlreadySent = false;
    return false;
  } else if (event.event === "$pageview" && onSdkPageview) {
    if (viewLeftToSdkAt) event.timestamp = viewLeftToSdkAt;
    viewLeftToSdkAt = null;
    onSdkPageview();
  }
  return true;
}

/** For tests: back to a page that has not set analytics up. */
export function resetAnalyticsForTests(): void {
  enabled = false;
  sink = null;
  registered = {};
  queue.length = 0;
  samplers.clear();
  currentView = null;
  pageId = "";
  optedOut = () => false;
  finishWaiting = null;
  onSdkPageview = null;
  viewLeftToSdkAt = null;
  sdkViewAlreadySent = false;
  if (watchingForHandoff && typeof window !== "undefined") {
    window.removeEventListener("pagehide", handOff);
    window.removeEventListener("pageshow", takeBackHandoff);
  }
  watchingForHandoff = false;
}

/**
 * Events fired so often that sending each one would dominate the event quota,
 * mapped to "send one in this many". Rolling is the site's core loop: users
 * re-roll dozens to thousands of times per visit, and even at one in ten
 * `hero_randomized` was a third of all events. Role buttons get clicked in
 * bursts, and every roll already carries the whole pool. Most shortcuts are
 * `r`, which is a roll. Keep these in step with the Valorant Agent Picker: the
 * two sites share one event quota.
 */
const SAMPLE_EVERY: Partial<Record<keyof EventMap, number>> = {
  hero_randomized: 20,
  perks_randomized: 10,
  hero_filters_changed: 10,
  keyboard_shortcut_used: 10,
};

/** Added to every event listed in {@link SAMPLE_EVERY}. */
export interface SampleProps {
  /**
   * How many occurrences this event stands for: 1 for a page's first, which
   * is always sent, and the sampling interval for the rest. Sum it, rather
   * than counting events, to estimate the true total; the estimate is
   * unbiased overall and within any breakdown, such as per hero.
   */
  sample_weight: number;
  /** Which occurrence this is since the page loaded, counting unsent ones. */
  page_occurrence: number;
}

/**
 * Keeps the first occurrence, so "did this visit roll at all" stays exact,
 * then each later one independently with probability 1/`every`.
 *
 * Random rather than every n-th on purpose. A fixed stride would hand each
 * kept event the weight of the rolls before it, crediting them to whatever
 * hero and pool the kept roll happened to have, and would drop the rolls after
 * a page's last kept one: a visit of 8 rolls, the typical length, would count
 * as 1. Here every kept event stands only for rolls like itself.
 */
export function createSampler(
  every: number,
  random: () => number = Math.random,
): () => SampleProps | null {
  let occurrences = 0;
  return () => {
    occurrences += 1;
    if (occurrences === 1) return { sample_weight: 1, page_occurrence: 1 };
    if (random() * every >= 1) return null;
    return { sample_weight: every, page_occurrence: occurrences };
  };
}

const samplers = new Map<keyof EventMap, () => SampleProps | null>();

function sampleFor(event: keyof EventMap): SampleProps | null | undefined {
  const every = SAMPLE_EVERY[event];
  if (every === undefined) return undefined;
  let sampler = samplers.get(event);
  if (!sampler) {
    sampler = createSampler(every);
    samplers.set(event, sampler);
  }
  return sampler();
}

/**
 * Share payloads travel in the `d` query param as unique blobs. Left alone
 * they would make every share link its own URL in PostHog, fragmenting the
 * pages you most want to compare — so the blob never leaves the browser.
 *
 * The overlay's companion room travels the same way and is worse to leak:
 * `room` is the secret that lets a page post rolls to a streamer's companion
 * view, `view` lets anyone watch it, and `control` lets its holder make the
 * overlay roll.
 */
const SECRET_PARAMS = new Set(["d", "room", "view", "control"]);
const QUERY_PARAM = /([?&])([^=&#]*)=([^&#]*)/g;

/** A query parameter's name as URLSearchParams reads it, or null if malformed. */
function paramName(raw: string): string | null {
  try {
    return decodeURIComponent(raw.replace(/\+/g, " "));
  } catch {
    return null;
  }
}

/**
 * A URL with share payloads and room keys replaced by a placeholder. Names
 * are compared decoded, as the pages read them: URLSearchParams takes
 * `?%64=` for `?d=`, so a link spelled that way still carries a payload.
 */
export function redactUrl(value: string): string {
  return value.replace(QUERY_PARAM, (match, separator, name) => {
    const decoded = paramName(name);
    // A name that will not decode is redacted too: better than guessing.
    if (decoded !== null && !SECRET_PARAMS.has(decoded)) return match;
    return `${separator}${name}=REDACTED`;
  });
}

/** One entry of a `$exception` event's `$exception_list`. */
type CapturedException = {
  mechanism?: { synthetic?: boolean };
  stacktrace?: { frames?: unknown[] };
};

/**
 * An extension or injected script that throws reaches `window.onerror` as a
 * bare message string. PostHog wraps it as a synthetic `$exception` with no
 * stack frames, so there is no source file to symbolicate and nothing that
 * ties it to our code. A `blob:` URL made in the page still carries our
 * origin, so the error wears our domain even though we own no worker. Drop
 * these; real errors keep their frames and pass through.
 */
export function isStacklessThirdPartyException(event: CaptureResult): boolean {
  if (event.event !== "$exception") return false;
  const list = event.properties?.$exception_list as
    | CapturedException[]
    | undefined;
  if (!Array.isArray(list) || list.length === 0) return false;
  return list.every(
    (exception) =>
      exception?.mechanism?.synthetic === true &&
      !exception?.stacktrace?.frames?.length,
  );
}

/** Event payloads are shallow; anything deeper than this is left as is. */
const MAX_SCRUB_DEPTH = 8;

/**
 * Redacts share payloads and room keys from every string in an event's
 * properties, at any depth and inside arrays: autocapture puts a clicked
 * link's href in `$elements_chain`, Web Vitals nest the page URL inside each
 * metric, and any property could end up holding a link. Keys too: heatmaps
 * key `$heatmap_data` by page URL.
 */
export function scrubSecrets(
  container: unknown,
  depth = 0,
  seen: WeakSet<object> = new WeakSet(),
): void {
  if (typeof container !== "object" || container === null) return;
  if (depth > MAX_SCRUB_DEPTH || seen.has(container)) return;
  seen.add(container);
  const record = container as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const value = record[key];
    if (typeof value === "string") record[key] = redactUrl(value);
    else scrubSecrets(value, depth + 1, seen);
    const safeKey = redactUrl(key);
    if (safeKey === key) continue;
    const scrubbed = record[key];
    delete record[key];
    // Two URLs that differ only in their secrets now share a key.
    const existing = record[safeKey];
    record[safeKey] =
      Array.isArray(existing) && Array.isArray(scrubbed)
        ? [...existing, ...scrubbed]
        : scrubbed;
  }
}

/** The design a page is shown in, and where that came from, for analytics. */
export function designForPage(
  pathname: string,
  search: string,
  choice: DesignChoice,
): { design: Design; origin: DesignOrigin } {
  if (LINK_DESIGN_PATHS.includes(pathname.replace(/\/$/, ""))) {
    return { design: overlayDesignFromSearch(search), origin: "link" };
  }
  return {
    design: choice.design,
    origin: choice.chosen ? "chosen" : "default",
  };
}

/**
 * Stamps `design` and `design_origin` on every event from here on. Adoption
 * of the new design is read off these: the share of visitors, pageviews or
 * rolls with `design = refresh`, and how many of them chose it.
 */
export function registerDesign(design: Design, origin: DesignOrigin): void {
  if (!enabled) return;
  const properties = { design, design_origin: origin };
  registered = { ...registered, ...properties };
  sink?.register(properties);
}

/** {@link registerDesign} for the page this runs on. */
export function registerPageDesign(): void {
  const { design, origin } = designForPage(
    window.location.pathname,
    window.location.search,
    readDesignChoice(),
  );
  registerDesign(design, origin);
}

export function track<E extends keyof EventMap>(
  event: E,
  properties: EventMap[E],
): void {
  if (!enabled) return;
  // Held only with consent: what happens while the visitor has opted out is
  // not sent should they opt back in before the SDK starts, nor counted
  // towards the sampling of what comes after.
  if (!sink && optedOut()) return;
  const sample = sampleFor(event);
  if (sample === null) return;
  const payload = sample ? { ...properties, ...sample } : properties;
  if (sink) {
    // No timestamp: the SDK batches only captures made without options.
    sink.capture(event, { ...payload });
  } else if (queue.length < MAX_QUEUED_EVENTS) {
    queue.push({
      event,
      properties: { ...pageContext(), ...registered, ...payload },
      timestamp: new Date(),
    });
  }
}
