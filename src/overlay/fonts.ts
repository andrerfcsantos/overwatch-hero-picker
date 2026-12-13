/**
 * The new design's card and companion also draw Config at 500 and 600, which
 * the classic ones never use. The pages preload the two faces both designs
 * need in their HTML; these two are preloaded only when the link asks for the
 * new design, so a cache-busting reload in OBS starts every font the card
 * draws with as early as the one it shows the hero in.
 */
const REFRESH_ONLY_FONTS = [
  "/assets/fonts/ConfigCondensedMedium.woff2",
  "/assets/fonts/ConfigCondensedSemiBold.woff2",
];

export function preloadRefreshFonts(): void {
  for (const href of REFRESH_ONLY_FONTS) {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "font";
    link.type = "font/woff2";
    link.crossOrigin = "anonymous";
    link.href = href;
    document.head.append(link);
  }
}
