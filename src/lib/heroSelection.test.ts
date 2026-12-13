import { describe, expect, test } from "vite-plus/test";
import { getAllHeroes, getHeroesByRole } from "@/data/heroes";
import {
  ALL_HEROES,
  defaultSelection,
  heroesWithSelection,
  selectionReducer,
  selectionToJson,
} from "./heroSelection";

const tanks = getHeroesByRole("TANK").map((hero) => hero.key);
const [first, second] = ALL_HEROES.map((hero) => hero.key);

describe("ALL_HEROES", () => {
  test("is the roster sorted by name", () => {
    expect(ALL_HEROES.map((hero) => hero.key)).toEqual(
      getAllHeroes().map((hero) => hero.key),
    );
  });
});

describe("heroesWithSelection", () => {
  test("marks the selected heroes and keeps the sorted order", () => {
    const heroes = heroesWithSelection(new Set([second]));
    expect(heroes.map((hero) => hero.key)).toEqual(
      ALL_HEROES.map((hero) => hero.key),
    );
    expect(heroes.filter((hero) => hero.selected).map((h) => h.key)).toEqual([
      second,
    ]);
  });

  test("hands out the same object for a hero whose state is unchanged", () => {
    const before = heroesWithSelection(new Set([first]));
    const after = heroesWithSelection(new Set([first, second]));
    expect(after[0]).toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
  });
});

describe("selectionReducer", () => {
  const all = defaultSelection();

  test("starts with every hero selected", () => {
    expect(all.size).toBe(ALL_HEROES.length);
  });

  test("toggles one hero, and ignores a hero that does not exist", () => {
    const off = selectionReducer(all, { type: "TOGGLE_HERO", key: first });
    expect(off.has(first)).toBe(false);
    expect(off.size).toBe(all.size - 1);
    const on = selectionReducer(off, { type: "TOGGLE_HERO", key: first });
    expect(on.has(first)).toBe(true);
    expect(selectionReducer(all, { type: "TOGGLE_HERO", key: "nobody" })).toBe(
      all,
    );
  });

  test("selects, unselects and isolates a role", () => {
    const none = selectionReducer(all, { type: "UNSELECT_ALL" });
    expect(none.size).toBe(0);
    const withTanks = selectionReducer(none, {
      type: "SET_ROLE_SELECTED",
      role: "TANK",
      selected: true,
    });
    expect([...withTanks].sort()).toEqual([...tanks].sort());
    const noTanks = selectionReducer(all, {
      type: "SET_ROLE_SELECTED",
      role: "TANK",
      selected: false,
    });
    expect(noTanks.size).toBe(all.size - tanks.length);
    const justTanks = selectionReducer(all, {
      type: "SELECT_JUST_ROLE",
      role: "TANK",
    });
    expect([...justTanks].sort()).toEqual([...tanks].sort());
    expect(selectionReducer(none, { type: "SELECT_ALL" }).size).toBe(all.size);
  });

  test("replaces the selection, dropping heroes that do not exist", () => {
    const next = selectionReducer(all, {
      type: "SET_SELECTIONS",
      selected: new Set([first, "nobody"]),
    });
    expect([...next]).toEqual([first]);
  });

  test("restores a saved selection over the current one", () => {
    const next = selectionReducer(all, {
      type: "RESTORE_SELECTIONS",
      selections: [
        { key: first, selected: false },
        { key: "nobody", selected: true },
      ],
    });
    // Heroes missing from the saved list keep their current state.
    expect(next.has(first)).toBe(false);
    expect(next.has(second)).toBe(true);
    expect(next.has("nobody")).toBe(false);
  });
});

describe("selectionToJson", () => {
  test("lists every hero with its state", () => {
    const json = selectionToJson(new Set([first]));
    expect(json).toHaveLength(ALL_HEROES.length);
    expect(json.find((entry) => entry.key === first)?.selected).toBe(true);
    expect(json.find((entry) => entry.key === second)?.selected).toBe(false);
  });
});
