import { describe, expect, test } from "vite-plus/test";

import {
  BEACON_ID_STORAGE_KEY,
  type BeaconEnvironment,
  beaconDistinctId,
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

function environment(storage = memoryStorage()) {
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  let ids = 0;
  const env: BeaconEnvironment = {
    storage,
    location: {
      href: "https://www.owheropicker.com/overlay/companion?view=SECRETVIEW&look=refresh",
      host: "www.owheropicker.com",
      pathname: "/overlay/companion",
    },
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
      $process_person_profile: false,
    });
  });

  test("never sends the room keys in the page URL or in properties", () => {
    const { env, sent } = environment();
    const sink = createBeaconSink("tok", "https://r.example.com", env);
    sink.capture(
      "companion_opened",
      {
        valid: true,
        can_roll: true,
        link: "https://x/overlay?room=SECRETROOM",
      } as never,
      new Date(),
    );
    const json = JSON.stringify(sent[0].body);
    expect(json).not.toContain("SECRETVIEW");
    expect(json).not.toContain("SECRETROOM");
    expect(json).toContain("view=REDACTED");
  });
});
