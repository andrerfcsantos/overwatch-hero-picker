/**
 * Kept apart from lib/posthog so it can be tested without the SDK.
 */

/** As much of the SDK as {@link keepingCurrentView} uses. */
interface PageviewState {
  getPageViewId?: () => string | undefined;
  pageViewManager?: object;
}

/**
 * The field of the SDK's pageview manager holding its current view, found by
 * value: the published bundles minify its name (`_currentPageview` in the
 * source), but the view itself keeps its `pageViewId`, which the public
 * `getPageViewId()` reads.
 */
function currentViewKey(sdk: PageviewState): string | undefined {
  const manager = sdk.pageViewManager as Record<string, unknown> | undefined;
  const id = sdk.getPageViewId?.();
  if (!manager || id === undefined) return undefined;
  return Object.keys(manager).find((key) => {
    const value = manager[key];
    return (
      typeof value === "object" &&
      value !== null &&
      (value as { pageViewId?: unknown }).pageViewId === id
    );
  });
}

/**
 * Runs `send` and puts the SDK's current view back as it was: each
 * `$pageview` captured becomes the view the SDK ties later events to, and a
 * view sent on another document's behalf is not this page's. Should the SDK
 * ever keep this state differently, events after a back/forward are tied to
 * the replayed view, as without this.
 */
export function keepingCurrentView(sdk: unknown, send: () => void): void {
  const state = sdk as PageviewState;
  const manager = state.pageViewManager as Record<string, unknown> | undefined;
  const before = currentViewKey(state);
  const saved = before === undefined ? undefined : manager?.[before];
  try {
    send();
  } finally {
    // Looked up again: with no view before, only now is there one to find.
    const key = currentViewKey(state) ?? before;
    if (manager && key !== undefined) manager[key] = saved;
  }
}

/** As much of a captured event as {@link restorePreviousView} reads. */
interface DroppedView {
  properties?: Record<string, unknown>;
  timestamp?: Date;
}

/**
 * For a `$pageview` dropped in `before_send`: the SDK made it the current
 * view as it captured it, so later events would be tied to a view that was
 * never sent. Puts back the one before it, as the event itself describes it.
 */
export function restorePreviousView(sdk: unknown, dropped: DroppedView): void {
  const state = sdk as PageviewState;
  const manager = state.pageViewManager as Record<string, unknown> | undefined;
  const key = currentViewKey(state);
  if (!manager || key === undefined) return;
  const properties = dropped.properties ?? {};
  const id = properties.$prev_pageview_id;
  if (typeof id !== "string") {
    manager[key] = undefined;
    return;
  }
  const pathname = properties.$prev_pageview_pathname;
  const duration = properties.$prev_pageview_duration;
  const at = dropped.timestamp ? new Date(dropped.timestamp).getTime() : NaN;
  manager[key] = {
    pathname: typeof pathname === "string" ? pathname : "",
    pageViewId: id,
    timestamp:
      typeof duration === "number" && !Number.isNaN(at)
        ? new Date(at - duration * 1000)
        : undefined,
  };
}

/**
 * For every `$pageview` as it is sent. The SDK notes each one as the
 * current view with the time and path it is sent at, and measures the next
 * view's `$prev_pageview_*` from that. A queued view is sent late, from
 * whatever route the visitor is on by then, and the SDK's own view of the
 * landing page is dated back in `before_send` to when the visitor arrived.
 * Puts the view's own time and path there instead, and takes the time it
 * was dated back by off the duration the event gives the view before it.
 */
export function syncCurrentView(sdk: unknown, view: DroppedView): void {
  const state = sdk as PageviewState;
  const manager = state.pageViewManager as Record<string, unknown> | undefined;
  const key = currentViewKey(state);
  if (!manager || key === undefined) return;
  const current = manager[key] as Record<string, unknown>;
  const properties = view.properties ?? {};
  if (current.pageViewId !== properties.$pageview_id) return;
  const next = { ...current };
  if (typeof properties.$pathname === "string") {
    next.pathname = properties.$pathname;
  }
  if (view.timestamp) {
    const at = new Date(view.timestamp);
    const noted = current.timestamp;
    const duration = properties.$prev_pageview_duration;
    if (noted instanceof Date && typeof duration === "number") {
      const datedBack = (noted.getTime() - at.getTime()) / 1000;
      properties.$prev_pageview_duration = Math.max(0, duration - datedBack);
    }
    next.timestamp = at;
  }
  manager[key] = next;
}
