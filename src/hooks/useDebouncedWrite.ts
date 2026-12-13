"use client";

import { useEffect, useState } from "react";
import { type Debounced, debounce, flushOnPageHide } from "@/lib/debounce";

/**
 * A debounced `write` for saving state that changes in bursts (a click per
 * hero, a keystroke per letter) to localStorage. What is still held is written
 * when the page is hidden or left, and when the component unmounts, so a
 * change is never lost to the delay.
 *
 * `write` is read once: pass a function that does not change between renders.
 */
export function useDebouncedWrite<T>(
  write: (value: T) => void,
  wait = 300,
): Debounced<[T]> {
  const [save] = useState(() => debounce(write, wait));

  useEffect(() => {
    const stop = flushOnPageHide(save.flush);
    return () => {
      stop();
      save.flush();
    };
  }, [save]);

  return save;
}
