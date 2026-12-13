import { describe, expect, test } from "vite-plus/test";

import { drawAhead, pickFrom, rollBasis, takeRoll } from "./roll";

const pool = [{ key: "ana" }, { key: "mercy" }, { key: "zarya" }];

/** A random source that replays `values`, for deterministic draws. */
function replay(...values: number[]): () => number {
  let i = 0;
  return () => values[i++];
}

describe("pickFrom", () => {
  test("picks by the random value", () => {
    expect(pickFrom(pool, null, false, () => 0)?.key).toBe("ana");
    expect(pickFrom(pool, null, false, () => 0.99)?.key).toBe("zarya");
  });

  test("never repeats the previous hero when asked not to", () => {
    for (const r of [0, 0.4, 0.99]) {
      expect(pickFrom(pool, "ana", true, () => r)?.key).not.toBe("ana");
    }
  });

  test("may repeat when that is allowed, or when nobody else is left", () => {
    expect(pickFrom(pool, "ana", false, () => 0)?.key).toBe("ana");
    expect(pickFrom([{ key: "ana" }], "ana", true, () => 0)?.key).toBe("ana");
  });

  test("an empty pool has nobody to give", () => {
    expect(pickFrom([], null, false)).toBeNull();
  });
});

describe("rollBasis", () => {
  test("changes with the pool", () => {
    expect(rollBasis(pool, "ana", false)).not.toBe(
      rollBasis(pool.slice(1), "ana", false),
    );
  });

  test("depends on the previous hero only while it cannot repeat", () => {
    expect(rollBasis(pool, "ana", false)).toBe(rollBasis(pool, "mercy", false));
    expect(rollBasis(pool, "ana", true)).not.toBe(
      rollBasis(pool, "mercy", true),
    );
    expect(rollBasis(pool, "ana", true)).not.toBe(
      rollBasis(pool, "ana", false),
    );
  });
});

describe("takeRoll", () => {
  test("uses the draw made ahead while nothing it depended on changed", () => {
    const ahead = drawAhead(pool, "ana", true, () => 0.99);
    expect(ahead?.hero.key).toBe("zarya");
    // A fresh draw would give mercy; the one drawn ahead wins.
    expect(takeRoll(ahead, pool, "ana", true, () => 0)?.key).toBe("zarya");
  });

  test("draws again when the pool changed since", () => {
    const ahead = drawAhead(pool, "ana", false, () => 0.99);
    const narrower = pool.slice(0, 2);
    expect(takeRoll(ahead, narrower, "ana", false, () => 0.99)?.key).toBe(
      "mercy",
    );
  });

  test("draws again when the rule or the previous hero changed since", () => {
    const ahead = drawAhead(pool, "mercy", true, replay(0));
    expect(ahead?.hero.key).toBe("ana");
    // Now ana is on screen and may not repeat: the draw no longer applies.
    expect(takeRoll(ahead, pool, "ana", true, () => 0)?.key).toBe("mercy");
    expect(takeRoll(ahead, pool, "mercy", false, () => 0.99)?.key).toBe(
      "zarya",
    );
  });

  test("draws when nothing was drawn ahead", () => {
    expect(takeRoll(null, pool, null, false, () => 0.5)?.key).toBe("mercy");
  });
});
