"use client";

import { DesignProvider } from "@/context/DesignContext";
import { HeroProvider } from "@/context/HeroContext";
import { PresetProvider } from "@/context/PresetContext";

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
 * their own (vite.overlay.config.ts), without React.
 */
export default function SiteChrome({
  children,
  navbar,
  footer,
  extras,
  analytics,
}: SiteChromeProps) {
  return (
    <DesignProvider>
      <HeroProvider>
        <PresetProvider>
          {navbar}
          {children}
          {footer}
          {extras}
          {analytics}
        </PresetProvider>
      </HeroProvider>
    </DesignProvider>
  );
}
