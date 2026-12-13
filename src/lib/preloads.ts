import { preload } from "react-dom";
import { ICON_SPRITE } from "@/data/spriteMap";

/**
 * Fetches the hero icon sprite sheet early on the pages that draw it, from
 * the page's server component. It used to be preloaded on every page, the
 * about page and the overlay included. Role icons need nothing: they are
 * drawn inline (lib/roleIcons).
 */
export function preloadHeroSprites(): void {
  preload(ICON_SPRITE.src, { as: "image" });
}
