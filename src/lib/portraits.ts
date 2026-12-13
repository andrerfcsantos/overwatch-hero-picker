/**
 * A hero's portrait on its own: 180 × 310, about 10 KB. Every view that shows
 * one hero (the picker, shared links, the overlay and its companion) uses
 * these rather than a sprite sheet of all of them.
 */
export function heroPortraitSrc(heroKey: string): string {
  return `/assets/imgs/heroes/portraits/${heroKey}.webp`;
}
