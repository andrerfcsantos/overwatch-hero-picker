"use client";

import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { getAllHeroes } from "@/data/heroes";
import { overlayDesignFromSearch } from "@/lib/design";
import { perksFromIndices } from "@/lib/heroService";
import { readRawParam } from "@/lib/overlay";
import { heroPortraitSrc } from "@/lib/overlayCard";
import {
  RoomConnectionStatus,
  RoomSocket,
  openRoomSocket,
} from "@/lib/rooms/client";
import {
  REROLL_BUTTON_REST_MS,
  REROLL_MESSAGE,
  ROOM_CONTROL_PARAM,
  ROOM_VIEW_PARAM,
  RoomRoll,
  isControlKey,
  isViewId,
  parseViewerMessage,
} from "@/lib/rooms/protocol";
import RoleSpriteIcon from "./RoleSpriteIcon";
import styles from "./CompanionContent.module.css";

const heroByKey = new Map(getAllHeroes().map((hero) => [hero.key, hero]));

type ViewState =
  | { status: "loading" }
  | { status: "invalid" }
  | {
      status: "ready";
      connection: RoomConnectionStatus;
      /** Undefined until the room has answered at least once. */
      roll: RoomRoll | null | undefined;
      overlayOnline: boolean;
      /** Bumped per roll so the card replays its entrance. */
      rolls: number;
      /** Whether the link carries the key that lets this page ask for a roll. */
      canRoll: boolean;
    };

const BASE_TITLE = "Stream companion | Overwatch Hero Picker";

function timeAgo(then: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return `${hours} h ago`;
}

/**
 * "Rolled 2 min ago", kept honest by its own timer: ticking in the page would
 * re-render the whole card every ten seconds for one line of text.
 */
function RolledAgo({ rolledAt }: { rolledAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);
  return <p className={styles.when}>Rolled {timeAgo(rolledAt, now)}</p>;
}

/** Keeps a phone's screen on while the page is visible. Best effort. */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;

    const request = async () => {
      if (document.visibilityState !== "visible" || lock) return;
      try {
        const sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) {
          void sentinel.release();
          return;
        }
        lock = sentinel;
        sentinel.addEventListener("release", () => {
          // oxlint-disable-next-line react-hooks/immutability -- `lock` is local to this effect, not render state
          if (lock === sentinel) lock = null;
        });
      } catch {
        // Denied, or the page is not visible; the screen just may sleep.
      }
    };

    // The browser drops the lock when the page is hidden; take it back.
    document.addEventListener("visibilitychange", request);
    void request();
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [active]);
}

/**
 * Shows the hero the streamer's overlay just rolled, live, on another screen.
 * The overlay publishes each roll to a room on the rooms Worker; this page
 * listens to that room with its view id, which can watch but not post.
 *
 * A link that also carries the room's control key gets a button that asks the
 * overlay for a new hero: a way to roll with no hotkey set up in OBS.
 */
export default function CompanionContent() {
  const [view, setView] = useState<ViewState>({ status: "loading" });
  // Like the overlay, this page is opened on a device that does not know the
  // streamer's design, so its link says which one to wear.
  const [refresh, setRefresh] = useState(false);
  const socketRef = useRef<RoomSocket | null>(null);
  const [resting, setResting] = useState(false);
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (restTimer.current) clearTimeout(restTimer.current);
    },
    [],
  );

  useEffect(() => {
    // Literal names only, so the keys are always ones analytics redacts.
    const viewId = readRawParam(window.location.search, ROOM_VIEW_PARAM);
    const controlParam = readRawParam(
      window.location.search,
      ROOM_CONTROL_PARAM,
    );
    // A malformed control key leaves a page that still shows the rolls.
    const control = isControlKey(controlParam) ? controlParam : null;
    // oxlint-disable-next-line react-hooks/set-state-in-effect -- the design is in the URL, which only exists after mount
    setRefresh(overlayDesignFromSearch(window.location.search) === "refresh");
    if (!isViewId(viewId)) {
      setView({ status: "invalid" });
      track("companion_opened", { valid: false, can_roll: false });
      return;
    }
    track("companion_opened", { valid: true, can_roll: control !== null });

    setView({
      status: "ready",
      connection: "connecting",
      roll: undefined,
      overlayOnline: false,
      rolls: 0,
      canRoll: control !== null,
    });

    const update = (
      change: (current: ViewState & { status: "ready" }) => ViewState,
    ) =>
      setView((current) =>
        current.status === "ready" ? change(current) : current,
      );

    const socket = openRoomSocket({
      target: { role: "viewer", viewId, control },
      onStatus: (connection) =>
        update((current) => ({ ...current, connection })),
      onMessage: (data) => {
        const message = parseViewerMessage(data);
        if (!message) return;
        update((current) => {
          switch (message.type) {
            case "state": {
              const changed = message.roll?.id !== current.roll?.id;
              return {
                ...current,
                roll: message.roll,
                overlayOnline: message.overlayOnline,
                rolls: changed ? current.rolls + 1 : current.rolls,
              };
            }
            case "roll":
              return {
                ...current,
                roll: message.roll,
                // Only the overlay posts rolls, so it is evidently online.
                overlayOnline: true,
                rolls:
                  message.roll.id === current.roll?.id
                    ? current.rolls
                    : current.rolls + 1,
              };
            case "presence":
              return { ...current, overlayOnline: message.overlayOnline };
          }
        });
      },
    });
    socketRef.current = socket;
    return () => {
      socket.close();
      socketRef.current = null;
    };
  }, []);

  // The overlay rolls, not this page: without it there is no one to ask.
  const canRoll =
    view.status === "ready" &&
    view.canRoll &&
    view.connection === "open" &&
    view.overlayOnline;

  const requestRoll = () => {
    // The room passes on one request every so often, so a faster press would
    // be dropped without a word.
    if (!canRoll || resting) return;
    if (!socketRef.current?.send(REROLL_MESSAGE)) return;
    track("companion_roll_requested", {});
    setResting(true);
    if (restTimer.current) clearTimeout(restTimer.current);
    restTimer.current = setTimeout(
      () => setResting(false),
      REROLL_BUTTON_REST_MS,
    );
  };

  useWakeLock(view.status === "ready");

  const roll = view.status === "ready" ? view.roll : undefined;
  const hero = roll ? heroByKey.get(roll.heroKey) : undefined;
  const perks = roll && hero ? perksFromIndices(hero.key, roll.perks) : null;

  // The tab title names the hero, for a second-monitor tab strip.
  useEffect(() => {
    document.title = hero ? `${hero.name} | Stream companion` : BASE_TITLE;
  }, [hero]);

  const pageClass = `${styles.page} ${refresh ? styles.refresh : ""}`;

  if (view.status === "loading") {
    return <main className={pageClass} />;
  }

  if (view.status === "invalid") {
    return (
      <main className={pageClass}>
        <div className={styles.message} role="alert">
          <h1>This companion link is invalid</h1>
          <p>
            Copy it again from the <strong>Stream overlay</strong> panel on the
            hero picker.
          </p>
        </div>
      </main>
    );
  }

  const status = (() => {
    if (view.connection !== "open") {
      return {
        tone: "muted",
        text:
          view.connection === "connecting" ? "Connecting…" : "Reconnecting…",
      };
    }
    if (view.roll === null) {
      return { tone: "muted", text: "Waiting for the overlay" };
    }
    return view.overlayOnline
      ? { tone: "live", text: "Live on stream" }
      : { tone: "idle", text: "Overlay hidden" };
  })();

  return (
    <main className={pageClass}>
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a live status line, not the result of a form */}
      <p className={`${styles.status} ${styles[status.tone]}`} role="status">
        <span className={styles.dot} aria-hidden="true" />
        {status.text}
      </p>

      {hero && roll ? (
        <div key={view.rolls} className={styles.card} data-hero={hero.key}>
          {/* next/image cannot optimise a static export; this file is already
              the small one. */}
          {/* oxlint-disable-next-line nextjs/no-img-element */}
          <img
            className={styles.portrait}
            src={heroPortraitSrc(hero.key)}
            width={180}
            height={310}
            alt={`${hero.name} portrait`}
            decoding="async"
          />
          <h1 className={styles.name}>
            <RoleSpriteIcon
              roleKey={hero.role}
              alt={hero.role}
              className={styles.roleIcon}
            />
            {hero.name}
          </h1>
          {perks &&
            (refresh ? (
              // Named rather than colour-coded, as on the site.
              <dl className={styles.perkList}>
                <div>
                  <dt>Minor perk</dt>
                  <dd>{perks.minor}</dd>
                </div>
                <div>
                  <dt>Major perk</dt>
                  <dd>{perks.major}</dd>
                </div>
              </dl>
            ) : (
              <p className={styles.perks}>
                <span className={styles.minorPerk}>{perks.minor}</span>
                <span className={styles.perkDivider}>|</span>
                <span className={styles.majorPerk}>{perks.major}</span>
              </p>
            ))}
          <RolledAgo rolledAt={roll.rolledAt} />
        </div>
      ) : roll ? (
        // A hero this page does not know: it was loaded before a site update
        // that added one, while the overlay already runs the new version.
        <div className={styles.message} role="alert">
          <p>
            The overlay rolled a hero this page doesn&apos;t know yet. Refresh
            the page to see it.
          </p>
        </div>
      ) : (
        view.roll === null && (
          <div className={styles.message}>
            <p>
              Your hero shows up here as soon as the overlay rolls one. If
              nothing appears, copy the overlay link into OBS again — it needs
              the companion turned on.
            </p>
          </div>
        )
      )}

      {view.canRoll && (
        <button
          type="button"
          className={styles.roll}
          onClick={requestRoll}
          // Announced rather than a disabled button, so keyboard focus stays
          // on it while the overlay reloads or the relay reconnects.
          aria-disabled={!canRoll || resting || undefined}
        >
          New hero
        </button>
      )}

      {!view.overlayOnline && view.roll && view.connection === "open" && (
        <p className={styles.hint}>
          This is the last hero. The next one appears when the overlay is shown
          again.
        </p>
      )}

      {view.canRoll &&
        !view.overlayOnline &&
        view.roll === null &&
        view.connection === "open" && (
          <p className={styles.hint}>
            The button works while the overlay is showing in OBS.
          </p>
        )}
    </main>
  );
}
