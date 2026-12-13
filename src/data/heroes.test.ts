import fs from "node:fs";
import path from "node:path";

import { describe, expect, test } from "vite-plus/test";

import { perksFromIndices, randomPerkIndices } from "@/lib/heroService";
import { SHARE_HERO_ORDER } from "@/lib/share/heroOrder";
import {
  SUB_ROLES,
  getAllHeroes,
  getHeroesBySubRole,
  getRankedHeroes,
  heroKeys,
} from "./heroes";
import { heroPerks } from "./heroPerks";
import { spritePositions } from "./spriteMap";

/** The icons are sprite sources only; portraits are also served one by one. */
const heroIconsDir = path.join(process.cwd(), "images/heroes/icons");
const heroPortraitsDir = path.join(
  process.cwd(),
  "public/assets/imgs/heroes/portraits",
);

/**
 * Snapshot of the published share index space. Share links encode hero indices
 * against it, so entries may only be APPENDED — never reordered or removed. Add
 * a new hero to the end of SHARE_HERO_ORDER and to the end of this list.
 */
const FROZEN_SHARE_ORDER_PREFIX = [
  "dva",
  "orisa",
  "reinhardt",
  "roadhog",
  "winston",
  "wreckingball",
  "zarya",
  "doomfist",
  "sigma",
  "junkerqueen",
  "ramattra",
  "mauga",
  "hazard",
  "domina",
  "bastion",
  "genji",
  "hanzo",
  "junkrat",
  "cassidy",
  "mei",
  "pharah",
  "reaper",
  "shion",
  "sierra",
  "soldier76",
  "sombra",
  "symmetra",
  "torbjorn",
  "tracer",
  "widowmaker",
  "ashe",
  "echo",
  "sojourn",
  "venture",
  "freja",
  "anran",
  "emre",
  "vendetta",
  "ana",
  "brigitte",
  "lucio",
  "mercy",
  "moira",
  "zenyatta",
  "baptiste",
  "kiriko",
  "lifeweaver",
  "illari",
  "juno",
  "jetpackcat",
  "mizuki",
  "wuyang",
  "dmon",
  "doctrine",
  "hudson",
];

describe("hero data", () => {
  test("includes Shion as a selectable Damage hero", () => {
    expect(getAllHeroes()).toContainEqual(
      expect.objectContaining({
        key: "shion",
        name: "Shion",
        role: "DAMAGE",
        selected: true,
      }),
    );
  });

  test("includes D.Mon as a selectable Tank hero", () => {
    expect(getAllHeroes()).toContainEqual(
      expect.objectContaining({
        key: "dmon",
        name: "D.Mon",
        role: "TANK",
        selected: true,
      }),
    );
  });

  test("includes Doctrine as a selectable Support hero", () => {
    expect(getAllHeroes()).toContainEqual(
      expect.objectContaining({
        key: "doctrine",
        name: "Doctrine",
        role: "SUPPORT",
        subRole: "SURVIVOR",
        selected: true,
      }),
    );
  });

  test("includes Hudson as a selectable Damage hero", () => {
    expect(getAllHeroes()).toContainEqual(
      expect.objectContaining({
        key: "hudson",
        name: "Hudson",
        role: "DAMAGE",
        subRole: "SPECIALIST",
        selected: true,
      }),
    );
  });

  test("lists Sombra as a Support Tactician", () => {
    expect(getAllHeroes()).toContainEqual(
      expect.objectContaining({
        key: "sombra",
        role: "SUPPORT",
        subRole: "TACTICIAN",
      }),
    );
  });

  test("has perk data for every hero", () => {
    for (const key of heroKeys) {
      expect(heroPerks[key]).toBeDefined();
      // Share links pack a perk choice into 4 bits per tier.
      expect(heroPerks[key].minor.length).toBeGreaterThan(0);
      expect(heroPerks[key].minor.length).toBeLessThanOrEqual(16);
      expect(heroPerks[key].major.length).toBeGreaterThan(0);
      expect(heroPerks[key].major.length).toBeLessThanOrEqual(16);
    }
  });

  test("retires only listed perks and leaves every hero one per tier", () => {
    for (const key of heroKeys) {
      const { retired } = heroPerks[key];
      for (const tier of ["minor", "major"] as const) {
        const perks = heroPerks[key][tier];
        const gone = retired?.[tier] ?? [];
        for (const perk of gone) {
          expect(perks).toContain(perk);
        }
        expect(perks.some((perk) => !gone.includes(perk))).toBe(true);
      }
    }
  });

  test("never rolls a retired perk", () => {
    const { minor, major, retired } = heroPerks.sombra;
    for (let i = 0; i < 200; i++) {
      const pick = randomPerkIndices("sombra");
      expect(retired?.minor).not.toContain(minor[pick!.minor]);
      expect(retired?.major).not.toContain(major[pick!.major]);
    }
  });

  test("rolls a perk that moved tier only in its new tier", () => {
    const { minor, major } = heroPerks.wreckingball;
    const rolled = { minor: new Set<string>(), major: new Set<string>() };
    for (let i = 0; i < 200; i++) {
      const pick = randomPerkIndices("wreckingball");
      rolled.minor.add(minor[pick!.minor]);
      rolled.major.add(major[pick!.major]);
    }
    expect([...rolled.minor].sort()).toEqual(["Multi-Ball", "Pack Rat"]);
    expect([...rolled.major].sort()).toEqual(["Hang Time", "Steamroller"]);
  });

  test("still shows retired perks from old share links", () => {
    expect(perksFromIndices("wreckingball", { minor: 1, major: 1 })).toEqual({
      minor: "Steamroller",
      major: "Adaptive Barrier",
    });
  });

  test("has sprite map entries and webp assets for every hero", () => {
    for (const key of heroKeys) {
      expect(spritePositions[key]).toBeDefined();
      expect(fs.existsSync(path.join(heroIconsDir, `${key}.webp`))).toBe(true);
      expect(fs.existsSync(path.join(heroPortraitsDir, `${key}.webp`))).toBe(
        true,
      );
    }
  });
});

describe("sub-roles", () => {
  test("gives every hero a sub-role belonging to its own role", () => {
    const roleOfSubRole = new Map(SUB_ROLES.map((s) => [s.key, s.role]));
    for (const hero of getAllHeroes()) {
      expect(roleOfSubRole.get(hero.subRole)).toBe(hero.role);
    }
  });

  test("covers every hero exactly once across the sub-roles", () => {
    const covered = SUB_ROLES.flatMap((s) =>
      getHeroesBySubRole(s.key).map((h) => h.key),
    );
    expect(new Set(covered).size).toBe(covered.length);
    expect([...covered].sort()).toEqual([...heroKeys].sort());
  });

  test("has no empty sub-role, so no built-in preset is empty", () => {
    for (const subRole of SUB_ROLES) {
      expect(getHeroesBySubRole(subRole.key).length).toBeGreaterThan(0);
    }
  });
});

describe("ranked eligibility", () => {
  test("leaves out the heroes that cannot be picked in Competitive Play", () => {
    const ranked = new Set(getRankedHeroes().map((h) => h.key));
    expect(ranked.has("jetpackcat")).toBe(false);
    expect(ranked.has("dmon")).toBe(false);
    expect(ranked.size).toBe(heroKeys.length - 2);
  });
});

describe("share hero order", () => {
  test("keeps the published index space unchanged", () => {
    expect(SHARE_HERO_ORDER.slice(0, FROZEN_SHARE_ORDER_PREFIX.length)).toEqual(
      FROZEN_SHARE_ORDER_PREFIX,
    );
  });

  test("has no duplicate entries", () => {
    expect(new Set(SHARE_HERO_ORDER).size).toBe(SHARE_HERO_ORDER.length);
  });

  test("covers every hero, so any hero can be shared", () => {
    const shareable = new Set(SHARE_HERO_ORDER);
    for (const key of heroKeys) {
      expect(shareable.has(key)).toBe(true);
    }
  });

  test("stays within the addressable index range", () => {
    // 255 is reserved as the "no hero" marker.
    expect(SHARE_HERO_ORDER.length).toBeLessThanOrEqual(255);
  });
});
