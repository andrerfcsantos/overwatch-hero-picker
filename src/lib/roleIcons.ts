/**
 * The three role icons, drawn inline. They used to be a sprite sheet: one
 * more request and image decode on every page that shows a role (the overlay
 * and its companion included), for three flat shapes a few hundred bytes of
 * path describe exactly.
 *
 * Traced from the 175×150 source images in images/roles, and drawn in the
 * same box, stretched to whatever box the icon is given, as the sprite was.
 * The fill is the sources' own: a lavender white at 85% opacity, which lets a
 * little of the background through. Their faint coloured fringe is under a
 * pixel at the 16 to 35 px the icons are shown at, so it is left out.
 */

export const ROLE_ICON_VIEWBOX = "0 0 175 150";
export const ROLE_ICON_FILL = "#ececff";
export const ROLE_ICON_OPACITY = 0.855;

/** One bullet of the damage icon: a pointed body and the band under it. */
function bullet(left: number, right: number): string {
  const mid = (left + right) / 2;
  return (
    `M${left} 110V40C${left} 30 ${mid - 4} 19.5 ${mid} 19.5` +
    `C${mid + 4} 19.5 ${right} 30 ${right} 40V110Z` +
    `M${left} 119H${right}V133H${left}Z`
  );
}

/**
 * One path per role, so overlapping parts (the support cross) are filled once
 * and the translucent fill does not darken where they meet.
 */
const ROLE_ICON_PATHS: Readonly<Record<string, string>> = {
  tank: "M87.5 17.5C113 17.5 135.5 24 135.5 32V85C135.5 92 110 120 87.5 136C65 120 39.5 92 39.5 85V32C39.5 24 62 17.5 87.5 17.5Z",
  damage: bullet(38, 63) + bullet(74, 100) + bullet(111, 136),
  support:
    "M73.5 23.5H99.5A6 6 0 0 1 105.5 29.5V121.5A6 6 0 0 1 99.5 127.5H73.5A6 6 0 0 1 67.5 121.5V29.5A6 6 0 0 1 73.5 23.5Z" +
    "M40.5 56.5H132.5A6 6 0 0 1 138.5 62.5V88.5A6 6 0 0 1 132.5 94.5H40.5A6 6 0 0 1 34.5 88.5V62.5A6 6 0 0 1 40.5 56.5Z",
};

/** The icon's path for a role, in any case; undefined for an unknown one. */
export function roleIconPath(role: string): string | undefined {
  return ROLE_ICON_PATHS[role.toLowerCase()];
}

/** The icon as markup, for pages built without React (see lib/overlayCard). */
export function roleIconSvg(
  role: string,
  className: string,
  label: string,
): string {
  const path = roleIconPath(role);
  if (!path) return "";
  const a11y = label
    ? `role="img" aria-label="${label}"`
    : `aria-hidden="true"`;
  return (
    `<svg ${a11y} class="${className}" viewBox="${ROLE_ICON_VIEWBOX}" preserveAspectRatio="none" focusable="false">` +
    `<path fill="${ROLE_ICON_FILL}" fill-opacity="${ROLE_ICON_OPACITY}" d="${path}"/></svg>`
  );
}
