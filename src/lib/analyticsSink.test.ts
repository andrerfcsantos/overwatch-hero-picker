import { afterEach, describe, expect, test } from "vite-plus/test";

import {
  type AnalyticsSink,
  enableAnalytics,
  registerDesign,
  resetAnalyticsForTests,
  setAnalyticsSink,
  track,
} from "./analytics";

function recordingSink() {
  const captured: {
    event: string;
    properties: Record<string, unknown>;
    timestamp: Date | undefined;
  }[] = [];
  const registered: Record<string, unknown>[] = [];
  const sink: AnalyticsSink = {
    capture: (event, properties, timestamp) =>
      captured.push({ event, properties, timestamp }),
    register: (properties) => registered.push(properties),
  };
  return { sink, captured, registered };
}

afterEach(() => resetAnalyticsForTests());

describe("track before and after the sink is ready", () => {
  test("is a no-op while analytics is off", () => {
    track("companion_link_reset", {});
    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    expect(captured).toEqual([]);
  });

  test("queues events until the sink arrives, keeping their time and order", () => {
    enableAnalytics();
    track("companion_link_reset", {});
    track("overlay_companion_toggled", { enabled: true });
    const queuedAt = new Date();

    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    expect(captured.map((c) => c.event)).toEqual([
      "companion_link_reset",
      "overlay_companion_toggled",
    ]);
    expect(captured[1].properties).toEqual({ enabled: true });
    for (const { timestamp } of captured) {
      expect(timestamp!.getTime()).toBeLessThanOrEqual(queuedAt.getTime());
    }

    // Live events carry no time of their own, so the SDK can batch them.
    track("companion_link_reset", {});
    expect(captured).toHaveLength(3);
    expect(captured[2].timestamp).toBeUndefined();
  });

  test("keeps the design a queued event was tracked under", () => {
    enableAnalytics();
    registerDesign("classic", "default");
    track("companion_link_reset", {});
    registerDesign("refresh", "chosen");

    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    expect(captured[0].properties).toMatchObject({
      design: "classic",
      design_origin: "default",
    });
  });

  test("replays designs registered while waiting, and forwards later ones", () => {
    enableAnalytics();
    registerDesign("refresh", "chosen");
    const { sink, registered } = recordingSink();
    setAnalyticsSink(sink);
    expect(registered).toEqual([
      { design: "refresh", design_origin: "chosen" },
    ]);
    registerDesign("classic", "chosen");
    expect(registered.at(-1)).toEqual({
      design: "classic",
      design_origin: "chosen",
    });
  });

  test("stops queueing at a bound when no sink ever arrives", () => {
    enableAnalytics();
    for (let i = 0; i < 500; i++) track("companion_link_reset", {});
    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    expect(captured).toHaveLength(100);
  });

  test("hands the sink its own copy of the properties", () => {
    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    const properties = { enabled: true };
    track("overlay_companion_toggled", properties);
    captured[0].properties.extra = 1;
    expect(properties).toEqual({ enabled: true });
  });
});
