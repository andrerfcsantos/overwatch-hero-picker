import { describe, expect, test } from "vite-plus/test";

import { keepingCurrentView, restorePreviousView } from "./posthogPageview";

/** Shaped like the published SDK, whose bundle minifies the field's name. */
function fakeSdk(current?: { pageViewId: string }) {
  const pageViewManager: Record<string, unknown> = { cu: current, other: 1 };
  return {
    pageViewManager,
    getPageViewId: () =>
      (pageViewManager.cu as { pageViewId?: string } | undefined)?.pageViewId,
    capturePageview: (id: string) => {
      pageViewManager.cu = { pageViewId: id };
    },
  };
}

describe("keepingCurrentView", () => {
  test("puts the SDK's current view back after sending, whatever its field is called", () => {
    const sdk = fakeSdk({ pageViewId: "own" });
    keepingCurrentView(sdk, () => sdk.capturePageview("replayed"));
    expect(sdk.getPageViewId()).toBe("own");
    expect(sdk.pageViewManager.other).toBe(1);
  });

  test("with no view before, leaves none after", () => {
    const sdk = fakeSdk();
    keepingCurrentView(sdk, () => sdk.capturePageview("replayed"));
    expect(sdk.getPageViewId()).toBeUndefined();
  });

  test("still sends when the SDK keeps no such state", () => {
    let sent = false;
    keepingCurrentView({}, () => {
      sent = true;
    });
    expect(sent).toBe(true);
  });
});

describe("restorePreviousView", () => {
  test("puts back the view a dropped one replaced", () => {
    const sdk = fakeSdk({ pageViewId: "sent" });
    sdk.capturePageview("dropped");
    restorePreviousView(sdk, {
      properties: {
        $pageview_id: "dropped",
        $prev_pageview_id: "sent",
        $prev_pageview_pathname: "/squad",
        $prev_pageview_duration: 2,
      },
      timestamp: new Date(10_000),
    });
    expect(sdk.getPageViewId()).toBe("sent");
    expect(sdk.pageViewManager.cu).toEqual({
      pageViewId: "sent",
      pathname: "/squad",
      timestamp: new Date(8_000),
    });
  });

  test("leaves no view when the dropped one was the first", () => {
    const sdk = fakeSdk();
    sdk.capturePageview("dropped");
    restorePreviousView(sdk, { properties: { $pageview_id: "dropped" } });
    expect(sdk.getPageViewId()).toBeUndefined();
  });
});
