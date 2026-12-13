import Script from "next/script";

const MEASUREMENT_ID = "G-JLMCGX0Z78";

/**
 * Google Analytics (gtag), rendered by SiteChrome on every page of the site,
 * in the browser only. Never on the overlay or its companion, which are built
 * apart from the site (vite.overlay.config.ts) and must keep it that way:
 * gtag's automatic page view sends the full page URL, and their links carry
 * room keys that must not leave the browser. For the same reason SiteChrome
 * leaves it out wherever a mistyped one of those links lands on the site
 * (see `mayCarryRoomKeys`). PostHog redacts them in `before_send`; gtag has
 * no equivalent hook.
 */
export default function GoogleAnalytics() {
  return (
    <>
      <Script
        async
        src={`https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`}
        strategy="afterInteractive"
        crossOrigin="anonymous"
      />
      <Script id="google-analytics" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());

          gtag('config', '${MEASUREMENT_ID}');
        `}
      </Script>
    </>
  );
}
