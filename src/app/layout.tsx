import type { Metadata } from "next";
import "./globals.css";
import "./refresh.css";
import SiteChrome from "@/components/SiteChrome";
import GoogleAnalytics from "@/components/GoogleAnalytics";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import KeyboardShortcutHint from "@/components/KeyboardShortcutHint";
import { preload } from "react-dom";
import { DESIGN_BOOT_SCRIPT } from "@/lib/design";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.owheropicker.com"),
  // A page opened from another page of the site learns only the origin, as
  // other sites already do by default. Overlay and companion links carry
  // room keys, and one mistyped or edited onto the site (its 404 page, or
  // any page with a room key in the query) would otherwise hand them, in
  // its URL, to the next page and its analytics. Static, so it holds before
  // any script has run.
  referrer: "strict-origin",
  title: "Overwatch Random Hero Picker | For teams and solo players",
  description:
    "Overwatch Hero Picker for teams and solo players. Get random heroes from the ones you select. Choose heroes for Quick Play, Competitive and other game modes.",
  openGraph: {
    locale: "en_US",
    type: "website",
    title: "Overwatch Random Hero Picker",
    description:
      "Overwatch Hero Picker for teams and solo players. Get random heroes from the ones you select. Choose heroes for Quick Play, Competitive and other game modes.",
    url: "https://www.owheropicker.com/",
    siteName: "Overwatch Random Hero Picker",
  },
  twitter: {
    card: "summary_large_image",
    title: "Overwatch Random Hero Picker",
    description:
      "Overwatch Hero Picker for teams and solo players. Get random heroes from the ones you select. Choose heroes for Quick Play, Competitive and other game modes.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Through React rather than <link> tags, which React 19 hoisted and also
  // left in place, so every one was in the HTML twice. Assets only some pages
  // draw are preloaded by those pages (see lib/preloads).
  preload("/assets/imgs/logo/hp-logo.webp", { as: "image" });
  preload("/assets/fonts/big_noodle_titling-webfont.woff2", {
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  });

  return (
    // The boot script below sets data-design before React hydrates, which
    // React would otherwise report as a mismatch on this one element.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Stamps the visitor's design on <html> before the first paint. */}
        <script
          id="design-boot"
          dangerouslySetInnerHTML={{ __html: DESIGN_BOOT_SCRIPT }}
        />
      </head>
      <body>
        <SiteChrome
          navbar={<Navbar />}
          footer={<Footer />}
          extras={<KeyboardShortcutHint />}
          analytics={<GoogleAnalytics />}
        >
          {children}
        </SiteChrome>
      </body>
    </html>
  );
}
