import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test";

import {
  type AnalyticsSink,
  enableAnalytics,
  notePageview,
  registerDesign,
  resetAnalyticsForTests,
  setAnalyticsSink,
  settleView,
  track,
} from "./analytics";
import type { CaptureResult } from "posthog-js/dist/module.slim";

/** A page of the site, as much of one as the handoff touches. */
function stubPage(href: string, title: string, storage: Map<string, string>) {
  const url = new URL(href);
  const page = Object.assign(new EventTarget(), {
    location: { href: url.href, host: url.host, pathname: url.pathname },
  });
  vi.stubGlobal("window", page);
  vi.stubGlobal("document", { title, visibilityState: "visible" });
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  return page;
}

/** A client-side route change: same document, new URL. */
function navigate(
  page: { location: { href: string; host: string; pathname: string } },
  href: string,
) {
  const url = new URL(href);
  page.location = { href: url.href, host: url.host, pathname: url.pathname };
}

function leave(page: EventTarget, persisted = false) {
  page.dispatchEvent(Object.assign(new Event("pagehide"), { persisted }));
}

/** A sink like the SDK's, which counts the page it starts on itself. */
function recordingSink({ countsLandingView = true } = {}) {
  const captured: {
    event: string;
    properties: Record<string, unknown>;
    timestamp: Date | undefined;
    leaving?: boolean;
  }[] = [];
  const replayed: string[] = [];
  const registered: Record<string, unknown>[] = [];
  const sink: AnalyticsSink = {
    capture: (event, properties, timestamp, leaving) =>
      captured.push({ event, properties, timestamp, leaving }),
    register: (properties) => registered.push(properties),
    countsLandingView,
    replay: (calls) => {
      for (const call of calls) replayed.push(call.event);
    },
  };
  return { sink, captured, replayed, registered };
}

/** The SDK sends the view of the page it started on, as `before_send` sees it. */
async function sdkSendsItsView(): Promise<CaptureResult & { kept: boolean }> {
  const event = {
    event: "$pageview",
    properties: { title: "SDK" },
  } as unknown as CaptureResult;
  const kept = settleView(event);
  await Promise.resolve();
  return Object.assign(event, { kept });
}

let storage: Map<string, string>;

beforeEach(() => {
  storage = new Map();
});

afterEach(() => {
  resetAnalyticsForTests();
  vi.unstubAllGlobals();
});

describe("handing queued events to the next page", () => {
  test("a page left before the SDK starts hands on its view and events", async () => {
    const first = stubPage("https://x.test/squad", "Squad", storage);
    enableAnalytics();
    registerDesign("refresh", "default");
    track("companion_link_reset", {});
    leave(first);
    resetAnalyticsForTests();

    stubPage("https://x.test/", "Picker", storage);
    enableAnalytics();
    track("companion_link_opened", {});
    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    await sdkSendsItsView();

    expect(captured.map((c) => c.event)).toEqual([
      "$pageview",
      "companion_link_reset",
      "companion_link_opened",
    ]);
    // Each counted on the page it happened on, under its own title and design.
    expect(captured[0].properties).toMatchObject({
      $pathname: "/squad",
      __queued_title: "Squad",
      design: "refresh",
    });
    expect(captured[1].properties).toMatchObject({ $pathname: "/squad" });
    expect(captured[2].properties).toMatchObject({ $pathname: "/" });
    for (const { timestamp } of captured)
      expect(timestamp).toBeInstanceOf(Date);
    // Sent once.
    expect(storage.size).toBe(0);
  });

  test("a page whose SDK started hands on nothing: it counted its own view", () => {
    const page = stubPage("https://x.test/", "Picker", storage);
    enableAnalytics();
    setAnalyticsSink(recordingSink().sink);
    track("companion_link_reset", {});
    leave(page);
    expect(storage.size).toBe(0);
  });

  test("redacts share payloads and room keys before storing them", () => {
    const page = stubPage(
      "https://x.test/share/hero?d=SECRET",
      "Hero",
      storage,
    );
    enableAnalytics();
    leave(page);
    expect(storage.get("analyticsHandoff")).not.toContain("SECRET");
    expect(storage.get("analyticsHandoff")).toContain("d=REDACTED");
  });

  test("a page restored from the back/forward cache takes its own view back", async () => {
    const page = stubPage("https://x.test/about", "About", storage);
    enableAnalytics();
    track("companion_link_reset", {});
    leave(page, true);
    expect(storage.size).toBe(1);

    page.dispatchEvent(
      Object.assign(new Event("pageshow"), { persisted: true }),
    );
    expect(storage.size).toBe(0);
    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    await sdkSendsItsView();
    // The SDK counts the page it starts on, so its own view is not sent.
    expect(captured.map((c) => c.event)).toEqual(["companion_link_reset"]);
  });

  test("ignores a handoff it cannot read", () => {
    storage.set("analyticsHandoff", "{not json");
    stubPage("https://x.test/", "Picker", storage);
    enableAnalytics();
    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    expect(captured).toEqual([]);
  });
});

describe("keeping the visit in order", () => {
  test("three documents left one after the other stay in order", async () => {
    for (const [path, event] of [
      ["/", "companion_link_reset"],
      ["/squad", "companion_link_opened"],
    ] as const) {
      const page = stubPage(`https://x.test${path}`, path, storage);
      enableAnalytics();
      track(event, {});
      leave(page);
      resetAnalyticsForTests();
      vi.unstubAllGlobals();
    }

    stubPage("https://x.test/about", "About", storage);
    enableAnalytics();
    track("companion_link_copied", { method: "clipboard" });
    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    await sdkSendsItsView();

    expect(
      captured.map((c) => `${c.event} ${String(c.properties.$pathname)}`),
    ).toEqual([
      "$pageview /",
      "companion_link_reset /",
      "$pageview /squad",
      "companion_link_opened /squad",
      "companion_link_copied /about",
    ]);
    const times = captured.map((c) => c.timestamp!.getTime());
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  test("routes left before the SDK starts are counted, the current one by the SDK", () => {
    const page = stubPage("https://x.test/", "Picker", storage);
    enableAnalytics();
    expect(notePageview()).toBeNull(); // Still the landing route.
    navigate(page, "https://x.test/squad");
    notePageview()?.("Squad");
    track("companion_link_reset", {});
    navigate(page, "https://x.test/about");
    notePageview()?.("About");

    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    expect(
      captured.map((c) => `${c.event} ${String(c.properties.$pathname)}`),
    ).toEqual([
      "$pageview /",
      "$pageview /squad",
      "companion_link_reset /squad",
    ]);
    expect(captured[1].properties.__queued_title).toBe("Squad");
    // The SDK watches routes itself from here.
    navigate(page, "https://x.test/");
    expect(notePageview()).toBeNull();
  });

  test("routes moved through before leaving are handed on too", () => {
    const page = stubPage("https://x.test/", "Picker", storage);
    enableAnalytics();
    navigate(page, "https://x.test/squad");
    notePageview();
    leave(page);
    resetAnalyticsForTests();

    stubPage("https://x.test/about", "About", storage);
    enableAnalytics();
    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    expect(captured.map((c) => c.properties.$pathname)).toEqual([
      "/",
      "/squad",
    ]);
  });
});

describe("tying events to the SDK's own view", () => {
  test("events after the view left to the SDK wait for it to be sent", async () => {
    stubPage("https://x.test/", "Picker", storage);
    enableAnalytics();
    const landedAt = Date.now();
    track("companion_link_reset", {});
    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    // Sent now, the SDK would tie it to whatever view came before its own.
    expect(captured).toEqual([]);
    track("companion_link_opened", {});
    expect(captured).toEqual([]);

    const view = await sdkSendsItsView();
    expect(captured.map((c) => c.event)).toEqual([
      "companion_link_reset",
      "companion_link_opened",
    ]);
    // Dated to when the visitor arrived, before the events it now precedes.
    expect(view.timestamp!.getTime()).toBeLessThanOrEqual(landedAt);
    // From here events go straight through.
    track("companion_link_copied", { method: "clipboard" });
    expect(captured).toHaveLength(3);
    expect(captured[2].timestamp).toBeUndefined();
  });

  test("a route left before the SDK starts goes first, then the SDK's view", async () => {
    const page = stubPage("https://x.test/", "Picker", storage);
    enableAnalytics();
    navigate(page, "https://x.test/squad");
    notePageview()?.("Squad");
    track("companion_link_reset", {});
    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    // The picker's view goes now; the squad's is the SDK's to send, and the
    // event on the squad page follows it.
    expect(captured.map((c) => c.properties.$pathname)).toEqual(["/"]);
    await sdkSendsItsView();
    expect(captured.map((c) => c.event)).toEqual([
      "$pageview",
      "companion_link_reset",
    ]);
  });

  test("stops waiting a moment after the page is visible", () => {
    vi.useFakeTimers();
    try {
      stubPage("https://x.test/", "Picker", storage);
      enableAnalytics();
      track("companion_link_reset", {});
      const { sink, captured } = recordingSink();
      setAnalyticsSink(sink);
      vi.advanceTimersByTime(999);
      expect(captured).toEqual([]);
      vi.advanceTimersByTime(1);
      expect(captured.map((c) => c.event)).toEqual(["companion_link_reset"]);
    } finally {
      vi.useRealTimers();
    }
  });

  test("a page left while waiting sends its view and what happened on it as it goes", async () => {
    const page = stubPage("https://x.test/", "Picker", storage);
    enableAnalytics();
    track("companion_link_reset", {});
    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    leave(page, true);
    expect(captured).toMatchObject([
      { event: "$pageview", leaving: true, properties: { $pathname: "/" } },
      { event: "companion_link_reset", leaving: true },
    ]);
    expect(storage.size).toBe(0);
    // Back from the back/forward cache, the SDK's own view of the page would
    // count it twice; the views after it are counted as usual.
    expect((await sdkSendsItsView()).kept).toBe(false);
    expect((await sdkSendsItsView()).kept).toBe(true);
  });

  test("a design switched to while waiting reaches the SDK for later events", async () => {
    stubPage("https://x.test/", "Picker", storage);
    enableAnalytics();
    registerDesign("classic", "default");
    const { sink, captured, registered } = recordingSink();
    setAnalyticsSink(sink);
    expect(registered).toEqual([
      { design: "classic", design_origin: "default" },
    ]);
    registerDesign("refresh", "chosen");
    track("companion_link_reset", {});
    await sdkSendsItsView();
    expect(registered.at(-1)).toEqual({
      design: "refresh",
      design_origin: "chosen",
    });
    expect(captured[0].properties).toMatchObject({ design: "refresh" });
  });

  test("a sink that counts no view of its own gets the held view too", () => {
    stubPage("https://x.test/", "Picker", storage);
    enableAnalytics();
    track("companion_link_reset", {});
    const { sink, captured } = recordingSink({ countsLandingView: false });
    setAnalyticsSink(sink);
    expect(captured.map((c) => c.event)).toEqual([
      "$pageview",
      "companion_link_reset",
    ]);
  });

  test("a page restored from the back/forward cache with its SDK running replays the rest as another document's", async () => {
    const page = stubPage("https://x.test/", "Picker", storage);
    enableAnalytics();
    const { sink, captured, replayed } = recordingSink();
    setAnalyticsSink(sink);
    await sdkSendsItsView();
    // The next document, left before its SDK started, handed on its view.
    storage.set(
      "analyticsHandoff",
      JSON.stringify([
        {
          event: "$pageview",
          properties: { $pathname: "/squad" },
          timestamp: new Date().toISOString(),
        },
      ]),
    );
    page.dispatchEvent(
      Object.assign(new Event("pageshow"), { persisted: true }),
    );
    expect(replayed).toEqual(["$pageview"]);
    expect(captured).toEqual([]);
    expect(storage.size).toBe(0);
  });
});

describe("a visitor who opted out", () => {
  test("keeps nothing for the next page, and drops what an earlier one left", () => {
    storage.set(
      "analyticsHandoff",
      JSON.stringify([
        {
          event: "$pageview",
          properties: { $pathname: "/squad" },
          timestamp: new Date().toISOString(),
        },
      ]),
    );
    const page = stubPage("https://x.test/", "Picker", storage);
    enableAnalytics({ isOptedOut: () => true });
    track("companion_link_reset", {});
    leave(page);
    expect(storage.size).toBe(0);
  });

  test("what happens while opted out is not sent after opting back in", () => {
    let optedOut = true;
    const page = stubPage("https://x.test/", "Picker", storage);
    enableAnalytics({ isOptedOut: () => optedOut });
    track("companion_link_reset", {});
    navigate(page, "https://x.test/squad");
    expect(notePageview()).toBeNull();
    optedOut = false;
    track("companion_link_opened", {});
    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    // Nothing held for the SDK's view to wait on: it counts the page itself.
    expect(captured.map((c) => c.event)).toEqual(["companion_link_opened"]);
  });

  test("what happens while opted out does not count towards sampling", () => {
    let optedOut = true;
    stubPage("https://x.test/", "Picker", storage);
    enableAnalytics({ isOptedOut: () => optedOut });
    track("keyboard_shortcut_used", { key: "r" });
    optedOut = false;
    track("keyboard_shortcut_used", { key: "r" });
    const { sink, captured } = recordingSink();
    setAnalyticsSink(sink);
    // The first roll with consent is the page's first, always sent.
    expect(captured).toMatchObject([
      {
        event: "keyboard_shortcut_used",
        properties: { sample_weight: 1, page_occurrence: 1 },
      },
    ]);
  });

  test("an opt-out made on the page is honoured as it is left", () => {
    let optedOut = false;
    const page = stubPage("https://x.test/", "Picker", storage);
    enableAnalytics({ isOptedOut: () => optedOut });
    track("companion_link_reset", {});
    optedOut = true;
    leave(page);
    expect(storage.size).toBe(0);
  });
});

describe("settleView", () => {
  test("puts back the title a handed-off view was seen under", () => {
    const event = {
      event: "$pageview",
      properties: { title: "Picker", __queued_title: "Squad" },
    } as unknown as CaptureResult;
    settleView(event);
    expect(event.properties).toEqual({ title: "Squad" });
  });

  test("leaves the SDK's own views alone when nothing waits on them", () => {
    const event = {
      event: "$pageview",
      properties: { title: "Picker" },
    } as unknown as CaptureResult;
    settleView(event);
    expect(event.properties).toEqual({ title: "Picker" });
  });
});
