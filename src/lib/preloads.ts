import { preload } from "react-dom";
import { ICON_SPRITE, ROLE_SPRITE } from "@/data/spriteMap";

/**
 * Fetches the hero icon and role sprite sheets early on the pages that draw
 * them, from the page's server component. They used to be preloaded on every
 * page, the about page and the overlay included.
 */
export function preloadHeroSprites(): void {
  preload(ICON_SPRITE.src, { as: "image" });
  preload(ROLE_SPRITE.src, { as: "image" });
}

/** Pages that show heroes by role but no roster of icons. */
export function preloadRoleSprite(): void {
  preload(ROLE_SPRITE.src, { as: "image" });
}
