import {
  type Design,
  OVERLAY_DESIGN_PARAM,
  overlayDesignFromSearch,
} from "@/lib/design";
import { randomHero } from "@/lib/heroService";
import { ShareErrorReason } from "@/lib/share/binary";
import { encodeShare, tryDecodeShare } from "@/lib/share/codec";
import { PickerPreset } from "@/lib/share/types";
import { SHARE_PARAM } from "@/lib/share/urls";
import {
  ROOM_CONTROL_PARAM,
  ROOM_PUBLISH_PARAM,
  ROOM_VIEW_PARAM,
  isRoomSecret,
} from "@/lib/rooms/protocol";
import { Hero } from "@/types/hero";
import { OVERLAY_PATH } from "@/lib/overlayPath";

/**
 * The stream overlay is a page streamers add to OBS as a Browser Source. OBS
 * runs it in its own embedded browser, which shares no storage with the
 * streamer's normal browser — so its filters and options travel in its URL
 * instead of being read from the picker's saved settings.
 */
export { OVERLAY_PATH };

/** Page that shows the overlay's hero on another screen, live. */
export const COMPANION_PATH = "/overlay/companion";

/** Optional key that rerolls while the overlay page itself has focus. */
export const OVERLAY_KEY_PARAM = "key";

/** Optional card size: a preset name, or a multiple of the default size. */
export const OVERLAY_SIZE_PARAM = "size";

/**
 * Card sizes offered in the setup panel, as multiples of the default card.
 * "Extra large" is the card as it first shipped; the default is half that.
 */
export const OVERLAY_SIZES = [
  { id: "small", label: "Small", scale: 0.75 },
  { id: "medium", label: "Medium", scale: 1 },
  { id: "large", label: "Large", scale: 1.5 },
  { id: "xl", label: "Extra large", scale: 2 },
] as const;

export type OverlaySize = (typeof OVERLAY_SIZES)[number]["id"];

export const DEFAULT_OVERLAY_SIZE: OverlaySize = "medium";

/** Bounds for a numeric `size`, so a typo cannot fill or vanish from the scene. */
export const MIN_OVERLAY_SCALE = 0.25;
export const MAX_OVERLAY_SCALE = 4;

export function isOverlaySize(value: unknown): value is OverlaySize {
  return OVERLAY_SIZES.some((size) => size.id === value);
}

/**
 * The card's scale for a `size` param. Accepts a preset name (`large`) or a
 * multiple of the default (`1.25`), clamped to sane bounds. Anything else, or
 * no value, is the default size.
 */
export function parseOverlayScale(value: string | null | undefined): number {
  if (!value) return 1;
  const trimmed = value.trim().toLowerCase();
  const preset = OVERLAY_SIZES.find((size) => size.id === trimmed);
  if (preset) return preset.scale;
  if (!/^\d*\.?\d+$/.test(trimmed)) return 1;
  const scale = Number(trimmed);
  if (!Number.isFinite(scale) || scale <= 0) return 1;
  return Math.min(MAX_OVERLAY_SCALE, Math.max(MIN_OVERLAY_SCALE, scale));
}

/** What the overlay uses when its URL carries no filters: every hero. */
export const DEFAULT_OVERLAY_PICKER: PickerPreset = {
  selected: [],
  showPortrait: true,
  showPerks: true,
  nonRepeating: false,
};

/**
 * Link to the overlay with the given filters and options. The payload is the
 * same picker-preset blob that "Share these filters" uses, so the codec's
 * versioning and validation cover it too.
 */
export function overlayUrl(
  picker: PickerPreset,
  size: OverlaySize = DEFAULT_OVERLAY_SIZE,
  /** Publish secret of the companion room, when the companion is on. */
  room: string | null = null,
  /** Which card to draw. Classic stays out of the link, as it always was. */
  design: Design = "classic",
): string {
  const encoded = encodeShare({ kind: "picker-preset", picker });
  // The default size stays out of the link, so it can change in one place.
  const sizeParam =
    size === DEFAULT_OVERLAY_SIZE ? "" : `&${OVERLAY_SIZE_PARAM}=${size}`;
  const roomParam = room ? `&${ROOM_PUBLISH_PARAM}=${room}` : "";
  const designParam =
    design === "classic" ? "" : `&${OVERLAY_DESIGN_PARAM}=${design}`;
  const path = `${OVERLAY_PATH}?${SHARE_PARAM}=${encoded}${sizeParam}${designParam}${roomParam}`;
  return absolute(path);
}

/**
 * Link to the companion page for a room's view id. Like the overlay, the page
 * is opened on a device that does not know the streamer's design, so a link
 * for the new card says so; a classic link stays as it always was.
 */
export function companionUrl(
  viewId: string,
  design: Design = "classic",
  /** The room's control key, for a companion that can also roll a new hero. */
  control: string | null = null,
): string {
  const designParam =
    design === "classic" ? "" : `&${OVERLAY_DESIGN_PARAM}=${design}`;
  const controlParam = control ? `&${ROOM_CONTROL_PARAM}=${control}` : "";
  return absolute(
    `${COMPANION_PATH}?${ROOM_VIEW_PARAM}=${viewId}${designParam}${controlParam}`,
  );
}

/**
 * The filters and options an overlay link carries. They are the picker's,
 * except that the streamer can keep perks off the card while still rolling
 * them for themselves on the site.
 */
export function overlayPicker(
  picker: PickerPreset,
  hidePerks: boolean,
): PickerPreset {
  return hidePerks ? { ...picker, showPerks: false } : picker;
}

/** Absolute link for copying. Client-only; falls back to a relative path. */
function absolute(path: string): string {
  if (typeof window === "undefined") return path;
  return new URL(path, window.location.origin).toString();
}

/**
 * The overlay is meant to run with OBS's "Shutdown source when not visible"
 * ticked, so every show is a fresh page load. Non-repeating mode therefore
 * has to remember the last hero across loads, not just in memory.
 */
export const LAST_HERO_STORAGE_KEY = "overlayLastHero";

type HeroStorage = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): HeroStorage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    // Storage can be blocked outright, in which case the getter throws.
    return undefined;
  }
}

/** The hero the overlay showed last, or "" when unknown. Never throws. */
export function readLastOverlayHero(
  storage: HeroStorage | undefined = defaultStorage(),
): string {
  try {
    return storage?.getItem(LAST_HERO_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Best effort: without storage, non-repeating mode only holds within a load. */
export function rememberOverlayHero(
  heroKey: string,
  storage: HeroStorage | undefined = defaultStorage(),
): void {
  try {
    storage?.setItem(LAST_HERO_STORAGE_KEY, heroKey);
  } catch {
    // Quota or privacy settings; nothing useful to do.
  }
}

/**
 * Picks the overlay's next hero and remembers it for the next page load.
 *
 * `previousHeroKey` is the hero this load already showed, or null on a fresh
 * load — the normal case with OBS's "Shutdown source when not visible", where
 * every show is a reload and the remembered hero stands in for it. Non-repeating
 * mode then avoids that hero. A remembered hero outside the pool is simply
 * never picked, and a one-hero pool still returns its hero.
 */
export function nextOverlayHero(
  pool: readonly Hero[],
  options: { nonRepeating: boolean; previousHeroKey: string | null },
  storage: HeroStorage | undefined = defaultStorage(),
): Hero {
  const previous = options.previousHeroKey ?? readLastOverlayHero(storage);
  const hero = randomHero([...pool], {
    preventRepeat: options.nonRepeating,
    previousHeroKey: previous,
  });
  rememberOverlayHero(hero.key, storage);
  return hero;
}

export interface KeyShortcut {
  /** Lowercased `KeyboardEvent.key`, with " " spelled "space". */
  key: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
}

const MODIFIERS = new Set(["ctrl", "control", "alt", "shift", "meta", "cmd"]);

/**
 * Parses a shortcut such as `F8`, `n` or `ctrl+shift+h`. Returns null for
 * anything that does not name exactly one non-modifier key.
 */
export function parseShortcut(
  value: string | null | undefined,
): KeyShortcut | null {
  if (!value) return null;
  const parts = value
    .toLowerCase()
    .split("+")
    .map((part) => part.trim());
  // "ctrl++" means ctrl and the plus key: splitting leaves two empty parts.
  if (parts.length >= 2 && parts.at(-1) === "" && parts.at(-2) === "") {
    parts.splice(-2, 2, "+");
  }
  if (parts.some((part) => part === "")) return null;

  const keys = parts.filter((part) => !MODIFIERS.has(part));
  if (keys.length !== 1) return null;

  return {
    key: keys[0] === " " ? "space" : keys[0],
    ctrl: parts.includes("ctrl") || parts.includes("control"),
    alt: parts.includes("alt"),
    shift: parts.includes("shift"),
    meta: parts.includes("meta") || parts.includes("cmd"),
  };
}

/**
 * Modifiers must match exactly, so `n` does not also fire on ctrl+n. Shift is
 * the exception for single printable characters: `?` already implies shift on
 * most layouts, and requiring the user to spell it out would be a trap.
 */
export function matchesShortcut(
  event: Pick<
    KeyboardEvent,
    "key" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey"
  >,
  shortcut: KeyShortcut,
): boolean {
  const key = event.key === " " ? "space" : event.key.toLowerCase();
  if (key !== shortcut.key) return false;
  if (event.ctrlKey !== shortcut.ctrl) return false;
  if (event.altKey !== shortcut.alt) return false;
  if (event.metaKey !== shortcut.meta) return false;
  const printable = shortcut.key.length === 1;
  if (!printable && event.shiftKey !== shortcut.shift) return false;
  if (printable && shortcut.shift && !event.shiftKey) return false;
  return true;
}

export type OverlayConfig =
  | {
      ok: true;
      picker: PickerPreset;
      shortcut: KeyShortcut | null;
      /** Multiple of the default card size. */
      scale: number;
      /** Publish secret for the companion room, or null when off. */
      room: string | null;
      /** Which card the link asks for. */
      design: Design;
    }
  | { ok: false; reason: ShareErrorReason; scale: number; design: Design };

/**
 * Reads one query parameter by its literal name, without the form-encoding
 * rule that turns "+" into a space.
 *
 * - Shortcuts use "+" as their separator, and a streamer typing
 *   `?key=ctrl+shift+h` into OBS means exactly that.
 * - Room keys are only honoured under the exact names the site generates.
 *   URLSearchParams would also accept `?%72oom=`, which the analytics
 *   redaction (and PostHog's own masking) would not recognise as `room`.
 */
export function readRawParam(search: string, name: string): string | null {
  for (const pair of search.replace(/^\?/, "").split("&")) {
    const separator = pair.indexOf("=");
    const key = separator === -1 ? pair : pair.slice(0, separator);
    if (key !== name) continue;
    try {
      return decodeURIComponent(
        separator === -1 ? "" : pair.slice(separator + 1),
      );
    } catch {
      return null;
    }
  }
  return null;
}

/** Reads the overlay's filters and optional test key from its query string. */
export function readOverlayConfig(search: string): OverlayConfig {
  const params = new URLSearchParams(search);
  const shortcut = parseShortcut(readRawParam(search, OVERLAY_KEY_PARAM));
  // The error card is sized too, so a broken link looks like the overlay it
  // replaces.
  const scale = parseOverlayScale(params.get(OVERLAY_SIZE_PARAM));
  // A malformed room is ignored rather than fatal: the overlay still works,
  // only the companion view stays empty.
  const roomParam = readRawParam(search, ROOM_PUBLISH_PARAM);
  const room = isRoomSecret(roomParam) ? roomParam : null;
  // The error card follows the link's design too, for the same reason it
  // follows its size.
  const design = overlayDesignFromSearch(search);
  const raw = params.get(SHARE_PARAM);

  if (!raw) {
    return {
      ok: true,
      picker: DEFAULT_OVERLAY_PICKER,
      shortcut,
      scale,
      room,
      design,
    };
  }

  const decoded = tryDecodeShare(raw);
  if (!decoded.ok) {
    return { ok: false, reason: decoded.reason, scale, design };
  }

  // A result link carries the filters that produced it, which are just as
  // usable here as a preset's.
  const { payload } = decoded;
  if (payload.kind === "picker-preset" || payload.kind === "hero-result") {
    return { ok: true, picker: payload.picker, shortcut, scale, room, design };
  }
  return { ok: false, reason: "malformed", scale, design };
}
