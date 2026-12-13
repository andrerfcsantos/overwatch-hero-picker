/**
 * Props that start loading a lazy component's code when the visitor shows
 * they are about to open it: a pointer over its opener, keyboard focus on it,
 * or a press (a touchscreen has no hover). `load` is the component's
 * `import()`; the bundler loads a module once, however often it is asked.
 */
export function preloadOnIntent(load: () => Promise<unknown>) {
  const start = () => {
    void load();
  };
  return { onPointerEnter: start, onFocus: start, onPointerDown: start };
}
