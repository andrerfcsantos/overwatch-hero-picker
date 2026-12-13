/**
 * The stream overlay (/overlay), in plain TypeScript.
 *
 * OBS runs this page in its own Chromium for hours, beside a game that wants
 * every CPU cycle, and the recommended setup reloads it, bypassing the cache,
 * on every roll. So it is built on its own (vite.overlay.config.ts) without
 * React, Next.js or the PostHog SDK: about 1% of the site's JavaScript, and
 * nothing left running between rolls. Its CSS and JS are inlined into the
 * HTML, so each of those reloads is one request before the portrait. It shares every rule with the site
 * through lib/: the link format, the hero pool, the card's markup and CSS.
 *
 * Overwatch has keyboard focus while the streamer plays, so the page cannot
 * hear key presses. The setup offers three ways around that:
 *
 * - One key: OBS gives every browser source a "Refresh cache of current page"
 *   hotkey. It reloads the page, and every load rolls a hero.
 * - Remote: with a companion room in the link, the room passes on roll
 *   requests from the companion page's button or a Stream Deck's roll link.
 * - Show and hide: one OBS hotkey bound to both Show and Hide for this
 *   source, pressed twice per hero, for streamers who want the card gone
 *   between rolls.
 *
 * The show and hide steps ask for "Shutdown source when not visible", so each
 * show is a fresh page load: the card fades in with a new hero, from an empty
 * source. Without that option OBS keeps the hidden page's last frame and draws
 * it for a moment when the source comes back, showing the previous hero before
 * the new one — nothing the page does can repaint while it is hidden. For that
 * setup the visibility event below still rolls on hide and replays the
 * entrance on show, so rerolling works, just less smoothly.
 */
import "./overlay.css";
import { preloadRefreshFonts } from "./fonts";
import styles from "@/components/OverlayContent.module.css";
import { getAllHeroes } from "@/data/heroes";
import {
  heroPoolProps,
  registerPageDesign,
  setAnalyticsSink,
  track,
} from "@/lib/analytics";
import { createBeaconSink } from "@/lib/analyticsBeacon";
import { perksFromIndices, randomPerkIndices } from "@/lib/heroService";
import {
  OVERLAY_SIZES,
  matchesShortcut,
  nextOverlayHero,
  readOverlayConfig,
} from "@/lib/overlay";
import { overlayCardHtml, overlayErrorHtml } from "@/lib/overlayCard";
import { openRoomSocket } from "@/lib/rooms/client";
import {
  generateRollId,
  isRerollMessage,
  publisherRollMessage,
} from "@/lib/rooms/protocol";
import { PickerPreset } from "@/lib/share/types";
import { Hero, PerkPick } from "@/types/hero";

/**
 * The event OBS fires on a browser source's page when the source is shown or
 * hidden (the eye toggle, a Show/Hide hotkey, or its scene going in or out of
 * view). See https://github.com/obsproject/obs-browser#available-events.
 */
const OBS_VISIBLE_EVENT = "obsSourceVisibleChanged";

type Trigger = "obs_load" | "obs_hidden" | "keyboard" | "remote";

const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST;
if (projectToken && host) {
  setAnalyticsSink(createBeaconSink(projectToken, host));
  // Which card the link asks for, on every event, as the SDK used to do.
  registerPageDesign();
}

const allHeroes = getAllHeroes();
const heroByKey = new Map(allHeroes.map((hero) => [hero.key, hero]));

/** Same rule as the picker: an empty (or entirely unknown) selection means every hero. */
function poolFor(picker: PickerPreset): Hero[] {
  const selected = picker.selected
    .map((key) => heroByKey.get(key))
    .filter((hero): hero is Hero => hero !== undefined);
  return selected.length > 0 ? selected : allHeroes;
}

const root = document.getElementById("overlay");
if (!(root instanceof HTMLElement)) throw new Error("#overlay is missing");

const config = readOverlayConfig(window.location.search);
const inObs = "obsstudio" in window;

if (config.design === "refresh") preloadRefreshFonts();
root.className = `${styles.root} ${config.design === "refresh" ? styles.refresh : ""}`;
root.style.setProperty("--overlay-scale", String(config.scale));

track("overlay_opened", {
  valid: config.ok,
  in_obs: inObs,
  has_key: config.ok && config.shortcut !== null,
  has_room: config.ok && config.room !== null,
  size:
    OVERLAY_SIZES.find((size) => size.scale === config.scale)?.id ?? "custom",
});

if (!config.ok) {
  root.innerHTML = overlayErrorHtml(styles);
} else {
  const { picker, shortcut, room } = config;
  // The link says which card to draw: OBS has no access to the design the
  // streamer picked on the site, and a link already on stream must keep the
  // look it was copied with.
  const refresh = config.design === "refresh";
  const pool = poolFor(picker);

  let current: { id: string; hero: Hero; perks: PerkPick | null } | null = null;
  let latestRollMessage: string | null = null;

  /** Draws the card afresh, which also replays its entrance. */
  const draw = () => {
    if (!current) return;
    const perks = picker.showPerks
      ? perksFromIndices(current.hero.key, current.perks)
      : null;
    root.innerHTML = overlayCardHtml(
      { hero: current.hero, perks, showPortrait: picker.showPortrait, refresh },
      styles,
    );
  };

  // Companion view: when the link carries a room, every roll is published to
  // it so the streamer can see the hero on another screen. The latest roll is
  // re-sent on each (re)connect, so a dropped connection catches up. Nothing
  // here can break the overlay itself: the socket swallows its own failures.
  // The room also passes on requests for a new hero, from the companion's
  // button or a roll link.
  const socket = room
    ? openRoomSocket({
        target: { role: "publisher", secret: room },
        onOpen: (send) => {
          if (latestRollMessage) send(latestRollMessage);
        },
        onMessage: (data) => {
          if (isRerollMessage(data)) reroll("remote");
        },
      })
    : null;

  function reroll(trigger?: Trigger) {
    if (pool.length === 0) return;
    const hero = nextOverlayHero(pool, {
      nonRepeating: picker.nonRepeating,
      previousHeroKey: current?.hero.key ?? null,
    });
    current = {
      id: generateRollId(),
      hero,
      perks: randomPerkIndices(hero.key),
    };
    draw();
    // Perks stay off the companion when they are off on stream.
    latestRollMessage = publisherRollMessage(
      current.id,
      hero.key,
      picker.showPerks ? current.perks : null,
    );
    socket?.send(latestRollMessage);
    // A load outside OBS is someone previewing the link, which is not a roll
    // anyone asked for — as with the picker's first hero. In OBS, a load is
    // how the recommended setup rerolls.
    if (trigger) {
      track("hero_randomized", {
        source: "overlay",
        trigger,
        hero_key: hero.key,
        hero_role: hero.role,
        non_repeating: picker.nonRepeating,
        perks_enabled: picker.showPerks,
        ...heroPoolProps(pool),
      });
    }
  }

  reroll(inObs ? "obs_load" : undefined);

  window.addEventListener(OBS_VISIBLE_EVENT, (event) => {
    const visible = (event as CustomEvent<{ visible?: boolean }>).detail
      ?.visible;
    if (visible === false) reroll("obs_hidden");
    // The entrance already played, unseen, when the hero was rolled while
    // hidden.
    else if (visible === true) draw();
  });

  document.addEventListener("keydown", (event) => {
    if (!shortcut || event.repeat) return;
    if (!matchesShortcut(event, shortcut)) return;
    event.preventDefault();
    reroll("keyboard");
  });
}
