/**
 * The stream companion (/overlay/companion), in plain TypeScript.
 *
 * Shows the hero the streamer's overlay just rolled, live, on another screen.
 * The overlay publishes each roll to a room on the rooms Worker; this page
 * listens to that room with its view id, which can watch but not post. A link
 * that also carries the room's control key gets a button that asks the
 * overlay for a new hero: a way to roll with no hotkey set up in OBS.
 *
 * Like the overlay (see main.ts), it is built on its own, without React,
 * Next.js or the PostHog SDK: it often sits open for a whole stream on a
 * phone, or on a screen of the PC running the game, and needs none of the
 * site around it.
 *
 * The page is a few elements kept for its whole life and updated in place:
 * the status line (so its pulse plays once per change, not per message) and
 * the button (so keyboard focus stays on it) are never redrawn. The card is
 * drawn afresh for each new roll, which replays its entrance.
 */
import "./companion.css";
import styles from "./companion.module.css";
import { preloadRefreshFonts } from "./fonts";
import { getAllHeroes } from "@/data/heroes";
import { registerPageDesign, setAnalyticsSink, track } from "@/lib/analytics";
import { createBeaconSink } from "@/lib/analyticsBeacon";
import { overlayDesignFromSearch } from "@/lib/design";
import { perksFromIndices } from "@/lib/heroService";
import { readRawParam } from "@/lib/overlay";
import { heroPortraitSrc } from "@/lib/portraits";
import { roleIconSvg } from "@/lib/roleIcons";
import { type RoomConnectionStatus, openRoomSocket } from "@/lib/rooms/client";
import {
  REROLL_BUTTON_REST_MS,
  REROLL_MESSAGE,
  ROOM_CONTROL_PARAM,
  ROOM_VIEW_PARAM,
  type RoomRoll,
  isControlKey,
  isViewId,
  parseViewerMessage,
} from "@/lib/rooms/protocol";
import { escapeHtml } from "@/lib/overlayCard";

const BASE_TITLE = "Stream companion | Overwatch Hero Picker";
/** How often "Rolled 2 min ago" is brought up to date. */
const WHEN_TICK_MS = 10_000;

const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;
if (projectToken && host) {
  setAnalyticsSink(createBeaconSink(projectToken, host));
  // Which design the link asks for, on every event, as the SDK used to do.
  registerPageDesign();
}

const heroByKey = new Map(getAllHeroes().map((hero) => [hero.key, hero]));

function timeAgo(then: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return `${hours} h ago`;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Keeps a phone's screen on while the page is visible. Best effort. */
function keepScreenOn(): void {
  if (!("wakeLock" in navigator)) return;
  let lock: WakeLockSentinel | null = null;
  const request = async () => {
    if (document.visibilityState !== "visible" || lock) return;
    try {
      const sentinel = await navigator.wakeLock.request("screen");
      lock = sentinel;
      sentinel.addEventListener("release", () => {
        if (lock === sentinel) lock = null;
      });
    } catch {
      // Denied, or the page is not visible; the screen just may sleep.
    }
  };
  // The browser drops the lock when the page is hidden; take it back.
  document.addEventListener("visibilitychange", () => void request());
  void request();
}

const root = document.getElementById("companion");
if (!(root instanceof HTMLElement)) throw new Error("#companion is missing");

// Like the overlay, this page is opened on a device that does not know the
// streamer's design, so its link says which one to wear.
const refresh = overlayDesignFromSearch(window.location.search) === "refresh";
if (refresh) {
  preloadRefreshFonts();
  document.documentElement.classList.add("refresh");
}
root.className = `${styles.page} ${refresh ? styles.refresh : ""}`;

// Literal names only, so the keys are always ones analytics redacts.
const viewId = readRawParam(window.location.search, ROOM_VIEW_PARAM);
const controlParam = readRawParam(window.location.search, ROOM_CONTROL_PARAM);
// A malformed control key leaves a page that still shows the rolls.
const control = isControlKey(controlParam) ? controlParam : null;

if (!isViewId(viewId)) {
  track("companion_opened", { valid: false, can_roll: false });
  const message = element("div", styles.message);
  message.setAttribute("role", "alert");
  message.append(element("h1", undefined, "This companion link is invalid"));
  const help = element("p");
  help.append(
    "Copy it again from the ",
    element("strong", undefined, "Stream overlay"),
    " panel on the hero picker.",
  );
  message.append(help);
  root.replaceChildren(message);
} else {
  track("companion_opened", { valid: true, can_roll: control !== null });
  startCompanion(root, viewId, control);
}

function startCompanion(
  root: HTMLElement,
  viewId: string,
  control: string | null,
): void {
  const state: {
    connection: RoomConnectionStatus;
    /** Undefined until the room has answered at least once. */
    roll: RoomRoll | null | undefined;
    overlayOnline: boolean;
    /** True for a while after a press, as the room drops faster ones. */
    resting: boolean;
  } = {
    connection: "connecting",
    roll: undefined,
    overlayOnline: false,
    resting: false,
  };

  // The status line, kept for the page's life.
  const status = element("p");
  status.setAttribute("role", "status");
  const dot = element("span", styles.dot);
  dot.setAttribute("aria-hidden", "true");
  const statusText = document.createTextNode("");
  status.append(dot, statusText);

  // Where the card or a message goes, and the hints under the button: each
  // a comment while empty, so the page's flex gap only counts what shows.
  let slot: ChildNode = document.createComment("roll");
  let slotKey: string | null = null;
  let hint: ChildNode = document.createComment("hint");
  let hintText: string | null = null;
  let when: HTMLElement | null = null;
  let whenTimer: ReturnType<typeof setInterval> | null = null;

  const button = control ? element("button", styles.roll, "New hero") : null;
  if (button) button.type = "button";

  root.replaceChildren(
    ...[status, slot, button, hint].filter((node) => node !== null),
  );

  const canRollNow = () =>
    control !== null &&
    state.connection === "open" &&
    state.overlayOnline &&
    !state.resting;

  const updateWhen = (rolledAt: number) => {
    if (when) when.textContent = `Rolled ${timeAgo(rolledAt, Date.now())}`;
  };

  const swapSlot = (key: string | null, next: () => ChildNode) => {
    if (key === slotKey) return;
    slotKey = key;
    const node = next();
    slot.replaceWith(node);
    slot = node;
  };

  const cardFor = (roll: RoomRoll): HTMLElement => {
    const hero = heroByKey.get(roll.heroKey);
    when = null;
    if (!hero) {
      // A hero this page does not know: it was loaded before a site update
      // that added one, while the overlay already runs the new version.
      const message = element("div", styles.message);
      message.setAttribute("role", "alert");
      message.append(
        element(
          "p",
          undefined,
          "The overlay rolled a hero this page doesn't know yet. Refresh the page to see it.",
        ),
      );
      return message;
    }

    const card = element("div", styles.card);
    card.dataset.hero = hero.key;
    const portrait = element("img", styles.portrait);
    portrait.src = heroPortraitSrc(hero.key);
    portrait.width = 180;
    portrait.height = 310;
    portrait.alt = `${hero.name} portrait`;
    portrait.decoding = "async";
    const name = element("h1", styles.name);
    // Static role data; the hero's name goes in as text.
    name.innerHTML = roleIconSvg(
      hero.role,
      styles.roleIcon,
      escapeHtml(hero.role),
    );
    name.append(hero.name);
    card.append(portrait, name);

    const perks = perksFromIndices(hero.key, roll.perks);
    if (perks) {
      if (refresh) {
        // Named rather than colour-coded, as on the site.
        const list = element("dl", styles.perkList);
        for (const [label, value] of [
          ["Minor perk", perks.minor],
          ["Major perk", perks.major],
        ]) {
          const row = element("div");
          row.append(
            element("dt", undefined, label),
            element("dd", undefined, value),
          );
          list.append(row);
        }
        card.append(list);
      } else {
        const line = element("p", styles.perks);
        line.append(
          element("span", styles.minorPerk, perks.minor),
          element("span", styles.perkDivider, "|"),
          element("span", styles.majorPerk, perks.major),
        );
        card.append(line);
      }
    }

    when = element("p", styles.when);
    updateWhen(roll.rolledAt);
    card.append(when);
    return card;
  };

  const render = () => {
    const { connection, roll, overlayOnline } = state;

    let tone: "muted" | "live" | "idle";
    let text: string;
    if (connection !== "open") {
      tone = "muted";
      text = connection === "connecting" ? "Connecting…" : "Reconnecting…";
    } else if (roll === null) {
      tone = "muted";
      text = "Waiting for the overlay";
    } else if (overlayOnline) {
      tone = "live";
      text = "Live on stream";
    } else {
      tone = "idle";
      text = "Overlay hidden";
    }
    // Only on a change: setting the class again would not restart the
    // pulse, but there is no reason to touch the element at all.
    const statusClass = `${styles.status} ${styles[tone]}`;
    if (status.className !== statusClass) status.className = statusClass;
    if (statusText.data !== text) statusText.data = text;

    if (roll) {
      // A new id is a new roll, and a new card that plays its entrance.
      swapSlot(`roll:${roll.id}`, () => cardFor(roll));
      if (whenTimer === null) {
        whenTimer = setInterval(() => {
          if (state.roll) updateWhen(state.roll.rolledAt);
        }, WHEN_TICK_MS);
      }
    } else if (roll === null) {
      swapSlot("waiting", () => {
        const message = element("div", styles.message);
        message.append(
          element(
            "p",
            undefined,
            "Your hero shows up here as soon as the overlay rolls one. If nothing appears, copy the overlay link into OBS again — it needs the companion turned on.",
          ),
        );
        return message;
      });
    }
    if (!roll) {
      when = null;
      if (whenTimer !== null) clearInterval(whenTimer);
      whenTimer = null;
    }

    // The tab title names the hero, for a second-monitor tab strip.
    const hero = roll ? heroByKey.get(roll.heroKey) : undefined;
    const title = hero ? `${hero.name} | Stream companion` : BASE_TITLE;
    if (document.title !== title) document.title = title;

    if (button) {
      // Announced rather than a disabled button, so keyboard focus stays on
      // it while the overlay reloads or the relay reconnects.
      if (canRollNow()) button.removeAttribute("aria-disabled");
      else button.setAttribute("aria-disabled", "true");
    }

    let nextHint: string | null = null;
    if (!overlayOnline && connection === "open") {
      if (roll) {
        nextHint =
          "This is the last hero. The next one appears when the overlay is shown again.";
      } else if (roll === null && control) {
        nextHint = "The button works while the overlay is showing in OBS.";
      }
    }
    if (nextHint !== hintText) {
      hintText = nextHint;
      const node: ChildNode = nextHint
        ? element("p", styles.hint, nextHint)
        : document.createComment("hint");
      hint.replaceWith(node);
      hint = node;
    }
  };

  const socket = openRoomSocket({
    target: { role: "viewer", viewId, control },
    onStatus: (connection) => {
      state.connection = connection;
      render();
    },
    onMessage: (data) => {
      const message = parseViewerMessage(data);
      if (!message) return;
      switch (message.type) {
        case "state":
          state.roll = message.roll;
          state.overlayOnline = message.overlayOnline;
          break;
        case "roll":
          state.roll = message.roll;
          // Only the overlay posts rolls, so it is evidently online.
          state.overlayOnline = true;
          break;
        case "presence":
          state.overlayOnline = message.overlayOnline;
          break;
      }
      render();
    },
  });

  let restTimer: ReturnType<typeof setTimeout> | null = null;
  button?.addEventListener("click", () => {
    // The overlay rolls, not this page: without it there is no one to ask.
    // The room passes on one request every so often, so a faster press would
    // be dropped without a word.
    if (!canRollNow()) return;
    if (!socket.send(REROLL_MESSAGE)) return;
    track("companion_roll_requested", {});
    state.resting = true;
    render();
    if (restTimer) clearTimeout(restTimer);
    restTimer = setTimeout(() => {
      state.resting = false;
      render();
    }, REROLL_BUTTON_REST_MS);
  });

  keepScreenOn();
  render();
}
