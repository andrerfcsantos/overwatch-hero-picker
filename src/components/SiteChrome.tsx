"use client";

import { usePathname } from "next/navigation";
import PageviewTracker from "@/components/PageviewTracker";
import { DesignProvider } from "@/context/DesignContext";
import { HeroProvider } from "@/context/HeroContext";
import { PresetProvider } from "@/context/PresetContext";
import { isOverlayPath } from "@/lib/overlayPath";

interface SiteChromeProps {
  children: React.ReactNode;
  /** Passed in from the layout so they can stay server components. */
  navbar: React.ReactNode;
  footer: React.ReactNode;
  extras?: React.ReactNode;
  /** Third-party analytics (see GoogleAnalytics). */
  analytics?: React.ReactNode;
}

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
  if (isOverlayPath(pathname)) return <>{children}</>;

  return (
    <DesignProvider>
      <HeroProvider>
        <PresetProvider>
          {navbar}
          {children}
          {footer}
          {extras}
          {analytics}
          <PageviewTracker />
        </PresetProvider>
      </HeroProvider>
    </DesignProvider>
  );
}
