"use client";

import { useEffect, useId, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { track } from "@/lib/analytics";
import { clearPanel, readPanel, writePanel } from "@/lib/panels";
import type { Design } from "@/lib/design";
import { OverlaySize } from "@/lib/overlay";
import { useOverlaySetup } from "@/hooks/useOverlaySetup";
import { Hero } from "@/types/hero";
import { preloadOnIntent } from "./preload";
import sheet from "./Sheet.module.css";
import { backdropClose } from "./sheet";
import ui from "./ui.module.css";

// Everything inside the sheet, with the card preview and the QR code, loads
// only when the sheet is about to open: most visitors never open it.
const loadBody = () => import("./OverlaySheetBody");
const OverlaySheetBody = dynamic(() => import("./OverlaySheetBody"));

/** What the card will show, taken from the roll that is on the page now. */
export interface OverlayPreview {
  hero: Hero | null;
  perks: { minor: string; major: string } | null;
  showPortrait: boolean;
  showPerks: boolean;
  nonRepeating: boolean;
}

interface OverlaySheetProps {
  /** Built on every render so the link always matches the current pool. */
  buildUrl: (
    size: OverlaySize,
    room: string | null,
    design: Design,
    hidePerks: boolean,
  ) => string;
  /** How many heroes are in the pool; none means every hero. */
  heroCount: number;
  totalHeroes: number;
  preview: OverlayPreview;
}

/**
 * The stream overlay's setup, in a sheet at the right edge of the page. It
 * reads top to bottom in the order a streamer does things: pick the card,
 * decide how they will see their own roll, put the link into OBS, then choose
 * how they will ask for a new hero.
 */
export default function OverlaySheet({
  buildUrl,
  heroCount,
  totalHeroes,
  preview,
}: OverlaySheetProps) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Kept here rather than in the body, so the streamer's choices last while
  // the sheet is closed, as they did when it was all one component. Almost
  // every streamer needs the companion, so it is on until they say otherwise.
  const setup = useOverlaySetup({
    buildUrl,
    heroCount,
    open,
    companionByDefault: true,
  });

  const show = (via: "button" | "link") => {
    track("overlay_setup_opened", { via });
    setOpen(true);
    writePanel("overlay");
  };

  // A link that names the sheet opens it, so a copied address brings whoever
  // follows it to the same place.
  useEffect(() => {
    // oxlint-disable-next-line react-hooks/set-state-in-effect -- the URL is only read after mount
    if (readPanel(window.location.search) === "overlay") show("link");
  }, []);

  return (
    <>
      <button
        type="button"
        className={ui.btn}
        aria-haspopup="dialog"
        onClick={() => show("button")}
        // The sheet's contents load on the way to a click, so they are
        // usually there by the time it lands.
        {...preloadOnIntent(loadBody)}
        title="Show your random hero on stream with OBS"
      >
        Stream overlay
      </button>

      {/* ph-no-capture keeps PostHog autocapture and session replay away from
          the links and QR code, which carry the companion room keys. */}
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- a click on the backdrop closes the sheet; the keyboard has Escape and the Close button */}
      <dialog
        ref={dialogRef}
        className={`${ui.page} ${sheet.sheet} ph-no-capture`}
        aria-labelledby={titleId}
        // The picker's shortcuts roll and apply presets, which is not what a
        // key pressed in here is for.
        data-shortcuts="off"
        onClose={() => {
          setOpen(false);
          clearPanel("overlay");
        }}
        {...backdropClose}
      >
        {/* Opens the dialog itself once it has loaded. */}
        {open && (
          <OverlaySheetBody
            setup={setup}
            heroCount={heroCount}
            totalHeroes={totalHeroes}
            preview={preview}
            dialogRef={dialogRef}
            titleId={titleId}
          />
        )}
      </dialog>
    </>
  );
}
