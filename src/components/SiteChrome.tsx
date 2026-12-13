"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import PageviewTracker from "@/components/PageviewTracker";
import { DesignProvider } from "@/context/DesignContext";
import { HeroProvider } from "@/context/HeroContext";
import { PresetProvider } from "@/context/PresetContext";
import { isOverlayPath, mayCarryRoomKeys } from "@/lib/overlayPath";

interface SiteChromeProps {
  children: React.ReactNode;
  /** Passed in from the layout so they can stay server components. */
  navbar: React.ReactNode;
  footer: React.ReactNode;
  extras?: React.ReactNode;
  /** Third-party analytics (see GoogleAnalytics), rendered after hydration. */
  analytics?: React.ReactNode;
}

/**
 * Whether the URL this document was opened with is free of room keys, read
 * once: a later route of the visit does not make the landing URL safe, and
 * Google Analytics, once loaded, stays.
 */
let landedWithoutRoomKeys: boolean | undefined;
function readLandedWithoutRoomKeys(): boolean {
  landedWithoutRoomKeys ??= !mayCarryRoomKeys(
    window.location.pathname,
    window.location.search,
  );
  return landedWithoutRoomKeys;
}
const subscribeToNothing = () => () => {};

/**
 * Wraps every page in the site's providers, navbar and footer. The stream
 * overlay and its companion are not pages of this app: they are built on
 * their own (vite.overlay.config.ts), without React. A path under /overlay
 * still reaches this app as its 404 page (a mistyped or cut-off link), and
 * there it gets nothing but the page itself: no Google Analytics, which
 * would send the room keys in the URL, and no providers, as the hero
 * provider would apply an overlay link's `?d=` to the picker's saved
 * selection.
 *
 * Google Analytics is only rendered in the browser, after hydration, and
 * only when the URL carries no room keys: the static HTML is the same for
 * every URL that reaches it (the 404 page serves them all), so it cannot
 * name the gtag script, which would have the browser preload it there too.
 *
 * Such a path is only ever opened directly, never reached through
 * client-side navigation, so the tree never switches shape mid-session.
 */
export default function SiteChrome({
  children,
  navbar,
  footer,
  extras,
  analytics,
}: SiteChromeProps) {
  const pathname = usePathname();
  const analyticsAllowed = useSyncExternalStore(
    subscribeToNothing,
    readLandedWithoutRoomKeys,
    () => false,
  );
  if (isOverlayPath(pathname)) return <>{children}</>;

  return (
    <DesignProvider>
      <HeroProvider>
        <PresetProvider>
          {navbar}
          {children}
          {footer}
          {extras}
          {analyticsAllowed && analytics}
          <PageviewTracker />
        </PresetProvider>
      </HeroProvider>
    </DesignProvider>
  );
}
