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
  settleQueuedTitle,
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
  vi.stubGlobal("document", { title });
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

function recordingSink() {
  const captured: {
    event: string;
    properties: Record<string, unknown>;
    timestamp: Date | undefined;
  }[] = [];
  const sink: AnalyticsSink = {
    capture: (event, properties, timestamp) =>
      captured.push({ event, properties, timestamp }),
    register: () => {},
  };
  return { sink, captured };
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
  test("a page left before the SDK starts hands on its view and events", () => {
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

  test("a page restored from the back/forward cache takes its own view back", () => {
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
  test("three documents left one after the other stay in order", () => {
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

describe("settleQueuedTitle", () => {
  test("puts back the title a handed-off view was seen under", () => {
    const event = {
      event: "$pageview",
      properties: { title: "Picker", __queued_title: "Squad" },
    } as unknown as CaptureResult;
    settleQueuedTitle(event);
    expect(event.properties).toEqual({ title: "Squad" });
  });

  test("leaves the SDK's own views alone", () => {
    const event = {
      event: "$pageview",
      properties: { title: "Picker" },
    } as unknown as CaptureResult;
    settleQueuedTitle(event);
    expect(event.properties).toEqual({ title: "Picker" });
  });
});
