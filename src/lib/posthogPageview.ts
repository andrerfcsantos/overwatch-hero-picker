/**
 * Kept apart from lib/posthog so it can be tested without the SDK.
 */

/** The part of the SDK's pageview state {@link keepingCurrentView} saves. */
interface PageviewState {
  pageViewManager?: { _currentPageview?: unknown };
}

/**
 * Runs `send` and puts the SDK's current view back as it was: each
 * `$pageview` captured becomes the view the SDK ties later events to, and a
 * view sent on another document's behalf is not this page's. The SDK keeps
 * this state on an internal field; should it ever move, events after a
 * back/forward are tied to the replayed view, as without this.
 */
export function keepingCurrentView(sdk: unknown, send: () => void): void {
  const manager = (sdk as PageviewState).pageViewManager;
  const saved = manager?._currentPageview;
  try {
    send();
  } finally {
    if (manager && "_currentPageview" in manager) {
      manager._currentPageview = saved;
    }
  }
}
