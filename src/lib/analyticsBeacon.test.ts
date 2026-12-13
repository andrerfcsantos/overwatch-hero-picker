import { describe, expect, test } from "vite-plus/test";

import {
  BEACON_ID_STORAGE_KEY,
  type BeaconEnvironment,
  beaconDistinctId,
  beaconOptedOut,
  createBeaconSink,
} from "./analyticsBeacon";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    data,
  };
}

function environment(storage = memoryStorage(), cookie = "") {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  let ids = 0;
  const env: BeaconEnvironment = {
    storage,
    location: {
      origin: "https://www.owheropicker.com",
      host: "www.owheropicker.com",
      pathname: "/overlay/companion",
    },
    cookie: () => cookie,
    send: (url, body) => {
      sent.push({ url, body: JSON.parse(body) });
      return true;
    },
    randomId: () => `id-${++ids}`,
  };
  return { env, sent, storage };
}

describe("beaconDistinctId", () => {
  test("keeps the id it stored before", () => {
    const storage = memoryStorage({ [BEACON_ID_STORAGE_KEY]: "kept" });
    expect(beaconDistinctId("tok", storage, () => "new")).toBe("kept");
  });

  test("adopts the full SDK's id, so existing overlays stay one visitor", () => {
    const storage = memoryStorage({
      ph_tok_posthog: JSON.stringify({ distinct_id: "from-sdk" }),
    });
    expect(beaconDistinctId("tok", storage, () => "new")).toBe("from-sdk");
    expect(storage.data.get(BEACON_ID_STORAGE_KEY)).toBe("from-sdk");
  });

  test("makes a new one when there is nothing to reuse, even without storage", () => {
    const storage = memoryStorage({ ph_tok_posthog: "not json" });
    expect(beaconDistinctId("tok", storage, () => "new")).toBe("new");
    expect(beaconDistinctId("tok", null, () => "fresh")).toBe("fresh");
  });
});

describe("createBeaconSink", () => {
  test("posts one PostHog event per capture to the proxy's /e/ endpoint", () => {
    const { env, sent } = environment();
    const sink = createBeaconSink("tok", "https://r.example.com/", env);
    sink.register({ design: "refresh", design_origin: "link" });
    const at = new Date("2026-12-13T10:00:00Z");
    sink.capture("companion_opened", { valid: true, can_roll: false }, at);

    expect(sent).toHaveLength(1);
    expect(sent[0].url).toBe("https://r.example.com/e/");
    const { body } = sent[0];
    expect(body.event).toBe("companion_opened");
    expect(body.timestamp).toBe("2026-12-13T10:00:00.000Z");
    expect(typeof body.uuid).toBe("string");
    expect(body.properties).toMatchObject({
      valid: true,
      can_roll: false,
      design: "refresh",
      design_origin: "link",
      token: "tok",
      distinct_id: "id-1",
      $pathname: "/overlay/companion",
      $current_url: "https://www.owheropicker.com/overlay/companion",
      $process_person_profile: false,
    });
  });

  test("stamps live events with the time they are sent", () => {
    const { env, sent } = environment();
    const sink = createBeaconSink("tok", "https://r.example.com", env);
    const before = Date.now();
    sink.capture("overlay_opened", {} as never);
    const sentAt = Date.parse(sent[0].body.timestamp as string);
    expect(sentAt).toBeGreaterThanOrEqual(before);
    expect(sentAt).toBeLessThanOrEqual(Date.now());
  });

  test("never sends the room keys, in the page URL or in properties", () => {
    const { env, sent } = environment();
    const sink = createBeaconSink("tok", "https://r.example.com", env);
    sink.capture(
      "companion_opened",
      {
        valid: true,
        can_roll: true,
        link: "https://x/overlay?room=SECRETROOM",
        encoded: "https://x/overlay?%72oom=ENCODEDROOM",
      } as never,
      new Date(),
    );
    const json = JSON.stringify(sent[0].body);
    expect(json).not.toContain("SECRETVIEW");
    expect(json).not.toContain("SECRETROOM");
    expect(json).not.toContain("ENCODEDROOM");
    expect(json).toContain("room=REDACTED");
  });
});

describe("opting out", () => {
  test("reads the SDK's opt-out from storage or a cookie", () => {
    const key = "__ph_opt_in_out_tok";
    expect(beaconOptedOut("tok", memoryStorage({ [key]: "0" }), "")).toBe(true);
    expect(beaconOptedOut("tok", memoryStorage({ [key]: "1" }), "")).toBe(
      false,
    );
    expect(beaconOptedOut("tok", null, `a=1; ${key}=0`)).toBe(true);
    expect(beaconOptedOut("tok", null, `${key}x=0`)).toBe(false);
    expect(beaconOptedOut("tok", memoryStorage(), "")).toBe(false);
  });

  test("an opted-out visitor gets no id and sends nothing", () => {
    const storage = memoryStorage({ __ph_opt_in_out_tok: "0" });
    const { env, sent } = environment(storage);
    const sink = createBeaconSink("tok", "https://r.example.com", env);
    sink.register({ design: "refresh" });
    sink.capture("overlay_opened", {} as never);
    expect(sent).toEqual([]);
    expect(storage.data.has(BEACON_ID_STORAGE_KEY)).toBe(false);
  });

  test("stops sending once the visitor opts out in another tab", () => {
    const storage = memoryStorage();
    const { env, sent } = environment(storage);
    const sink = createBeaconSink("tok", "https://r.example.com", env);
    sink.capture("companion_opened", { valid: true, can_roll: true });
    storage.setItem("__ph_opt_in_out_tok", "0");
    sink.capture("companion_opened", { valid: true, can_roll: true });
    expect(sent).toHaveLength(1);
  });
});
