import { describe, expect, test } from "vite-plus/test";

import { keepingCurrentView } from "./posthogPageview";

describe("keepingCurrentView", () => {
  test("puts the SDK's current view back after sending", () => {
    const sdk = {
      pageViewManager: { _currentPageview: { pageViewId: "own" } },
    };
    keepingCurrentView(sdk, () => {
      sdk.pageViewManager._currentPageview = { pageViewId: "replayed" };
    });
    expect(sdk.pageViewManager._currentPageview).toEqual({ pageViewId: "own" });
  });

  test("still sends when the SDK keeps no such state", () => {
    let sent = false;
    keepingCurrentView({}, () => {
      sent = true;
    });
    expect(sent).toBe(true);
  });
});
