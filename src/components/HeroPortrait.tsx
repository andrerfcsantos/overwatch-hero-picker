"use client";

import { whenIdle } from "@/lib/idle";
import { heroPortraitSrc } from "@/lib/portraits";

/** Portraits already asked for this visit; each is fetched at most once. */
const warmed = new Set<string>();

interface HeroPortraitProps {
  heroKey: string;
  alt: string;
  className?: string;
  /** For the roll the page is about: fetched ahead of other images. */
  priority?: boolean;
  ref?: React.Ref<HTMLImageElement>;
}

/**
 * One hero's portrait, as its own image file. The views that show a single
 * portrait use this rather than the portrait sprite sheet, which holds every
 * hero and is many times the size of the one picture on screen.
 *
 * The size is in the classes that place it, as it was for the sprite; the
 * width and height here give the browser the shape before the file arrives.
 * Those classes set one side and let the aspect ratio set the other, so they
 * have to set the other to `auto`, which overrides these attributes.
 */
export default function HeroPortrait({
  heroKey,
  alt,
  className,
  priority = false,
  ref,
}: HeroPortraitProps) {
  // On the page, so the warming below need not fetch it again. Idempotent,
  // so harmless to repeat in a render.
  warmed.add(heroKey);
  return (
    // oxlint-disable-next-line nextjs/no-img-element -- a static export has no image optimizer; the file is already sized and in WebP
    <img
      ref={ref}
      src={heroPortraitSrc(heroKey)}
      alt={alt}
      width={180}
      height={310}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
      className={className}
      // A block, like the sprite's <div> it replaces, so the same classes
      // (mx-auto, a grid cell) place it the same way.
      style={{ display: "block" }}
    />
  );
}

/**
 * Fetches and decodes a portrait ahead of being shown, so it appears at once
 * when it is. Idle time by default, or straight away with `{ now: true }`
 * for one the visitor is about to ask for. Each portrait is warmed once per
 * page load, and never once the page has drawn it; the browser's caches keep
 * it after that. Returns a function that cancels the warm-up if it has not
 * started.
 */
export function warmPortrait(
  heroKey: string,
  { now = false }: { now?: boolean } = {},
): () => void {
  if (warmed.has(heroKey)) return () => {};
  const warm = () => {
    if (warmed.has(heroKey)) return;
    warmed.add(heroKey);
    const image = new Image();
    image.decoding = "async";
    image.src = heroPortraitSrc(heroKey);
    // Decoding is what would otherwise happen as it is shown. A failure only
    // means it is fetched again then.
    image.decode().catch(() => warmed.delete(heroKey));
  };
  if (now) {
    warm();
    return () => {};
  }
  return whenIdle(warm);
}
