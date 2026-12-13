"use client";

import { useEffect, useRef } from "react";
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

/** Starts fetching a portrait, if nothing has asked for it yet. */
export function warmPortrait(heroKey: string) {
  if (warmed.has(heroKey)) return;
  warmed.add(heroKey);
  const image = new Image();
  image.decoding = "async";
  image.src = heroPortraitSrc(heroKey);
}

/** How many more portraits each roll warms. */
const WARM_PER_ROLL = 3;

/**
 * Fetches a few portraits from the pool the next roll draws from, while the
 * browser is idle, so a reroll is likely to land on one already in the cache
 * instead of an empty frame. A few per roll, never the whole roster up front:
 * most visits roll a handful of times.
 *
 * Only a roll asks for more, or the pool appearing (after hydration, or when
 * portraits are turned on): the pool is read when that happens, so editing
 * the selection between rolls fetches nothing. An empty pool (portraits are
 * hidden) warms nothing.
 */
export function useWarmPortraits(poolKeys: readonly string[], roll: number) {
  const pool = useRef(poolKeys);
  useEffect(() => {
    pool.current = poolKeys;
  });
  const hasPool = poolKeys.length > 0;

  useEffect(() => {
    const candidates = pool.current.filter((key) => !warmed.has(key));
    if (candidates.length === 0) return;
    const warm = () => {
      for (let i = 0; i < WARM_PER_ROLL && candidates.length > 0; i++) {
        const [key] = candidates.splice(
          Math.floor(Math.random() * candidates.length),
          1,
        );
        warmPortrait(key);
      }
    };
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(warm, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 1000);
    return () => clearTimeout(id);
    // hasPool only marks when to run; the pool itself is read from the ref.
  }, [roll, hasPool]);
}
