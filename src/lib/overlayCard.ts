import { ROLE_SPRITE, roleSpritePositions } from "@/data/spriteMap";
import { Hero } from "@/types/hero";

/**
 * The stream overlay's card, as markup. The overlay page is plain JavaScript
 * (see src/overlay), so OBS never loads React, and the setup panel's preview
 * renders the same string through React: one implementation, so the preview
 * cannot drift from what OBS will show.
 *
 * `classes` is the CSS module the card is styled by (OverlayContent.module.css)
 * as the current build named it: the site's and the overlay's builds hash
 * class names differently.
 */
export type OverlayCardClasses = Readonly<Record<string, string>>;

export interface OverlayCardData {
  hero: Pick<Hero, "key" | "name" | "role">;
  /** Null when the link leaves perks off. */
  perks: { minor: string; major: string } | null;
  showPortrait: boolean;
  /** The new design's card; it has to sit inside an element with `refresh`. */
  refresh: boolean;
}

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

/** One portrait per hero, 180×310: about 10 KB, where the sprite sheet is 660. */
export function heroPortraitSrc(heroKey: string): string {
  return `/assets/imgs/heroes/portraits/${heroKey}.webp`;
}

function roleIconHtml(role: string, className: string): string {
  const pos = roleSpritePositions[role.toLowerCase()];
  if (!pos) return "";
  const x =
    ROLE_SPRITE.columns <= 1 ? 0 : (pos.col / (ROLE_SPRITE.columns - 1)) * 100;
  const style = [
    `background-image:url(${ROLE_SPRITE.src})`,
    `background-position:${x}% 0%`,
    `background-size:${ROLE_SPRITE.columns * 100}% 100%`,
    "background-repeat:no-repeat",
  ].join(";");
  return `<span role="img" aria-label="${escapeHtml(role)}" class="${className}" style="${style}"></span>`;
}

export function overlayCardHtml(
  { hero, perks, showPortrait, refresh }: OverlayCardData,
  classes: OverlayCardClasses,
): string {
  const portrait = showPortrait
    ? `<img class="${classes.portrait}" src="${heroPortraitSrc(hero.key)}" width="180" height="310" alt="${escapeHtml(`${hero.name} portrait`)}" decoding="async">`
    : "";
  let perkList = "";
  if (perks) {
    const minor = escapeHtml(perks.minor);
    const major = escapeHtml(perks.major);
    perkList = refresh
      ? // Named rather than colour-coded, as on the site.
        `<dl class="${classes.perkList}"><dt>Minor</dt><dd>${minor}</dd><dt>Major</dt><dd>${major}</dd></dl>`
      : `<span class="${classes.perks}"><span class="${classes.minorPerk}">${minor}</span><span class="${classes.perkDivider}">|</span><span class="${classes.majorPerk}">${major}</span></span>`;
  }
  return (
    `<div class="${classes.card}" data-hero="${escapeHtml(hero.key)}">` +
    portrait +
    `<div class="${classes.text}">` +
    `<span class="${classes.label}">Random hero</span>` +
    `<span class="${classes.name}">${roleIconHtml(hero.role, classes.roleIcon)}${escapeHtml(hero.name)}</span>` +
    perkList +
    `</div></div>`
  );
}

/** Shown in place of the card when the link cannot be read. */
export function overlayErrorHtml(classes: OverlayCardClasses): string {
  return (
    `<div class="${classes.card} ${classes.error}" role="alert">` +
    `<span class="${classes.label}">Hero picker overlay</span>` +
    `<span class="${classes.errorText}">This overlay link is invalid. Copy a new one from owheropicker.com.</span>` +
    `</div>`
  );
}
