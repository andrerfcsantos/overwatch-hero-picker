/** A debounced function, with ways to settle what it is still holding. */
export interface Debounced<Args extends unknown[]> {
  (...args: Args): void;
  /** Runs the held call now, if there is one. */
  flush: () => void;
  /** Drops the held call without running it. */
  cancel: () => void;
  /** True while a call is waiting to run. */
  pending: () => boolean;
}

/**
 * Holds calls to `fn` until `wait` ms pass without another, then runs the
 * last one. Meant for writes that only the latest value matters to, such as
 * saving state to localStorage on every keystroke: `flush` is there for the
 * moments the page may go away before the timer fires.
 */
export function debounce<Args extends unknown[]>(
  fn: (...args: Args) => void,
  wait: number,
): Debounced<Args> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let held: Args | null = null;

  const run = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    const args = held;
    held = null;
    if (args) fn(...args);
  };

  const debounced = (...args: Args) => {
    held = args;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(run, wait);
  };

  debounced.flush = run;
  debounced.cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    held = null;
  };
  debounced.pending = () => held !== null;

  return debounced;
}

/**
 * Calls `flush` when the page is hidden or unloaded, the last moments a
 * pending write is sure to land: `pagehide` for a navigation or a closed tab,
 * and a hidden page for a mobile browser that may discard it without one.
 * Returns the function that stops listening.
 */
export function flushOnPageHide(flush: () => void): () => void {
  const onVisibility = () => {
    if (document.visibilityState === "hidden") flush();
  };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", onVisibility);
  return () => {
    window.removeEventListener("pagehide", flush);
    document.removeEventListener("visibilitychange", onVisibility);
  };
}
