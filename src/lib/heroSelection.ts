import { Hero, HeroRole } from "@/types/hero";
import { getAllHeroes } from "@/data/heroes";

/**
 * Every hero, sorted by name once. Names and order never change at runtime, so
 * nothing needs to sort them again when the selection does.
 */
export const ALL_HEROES: readonly Hero[] = getAllHeroes();

const HERO_BY_KEY = new Map(ALL_HEROES.map((hero) => [hero.key, hero]));

// Each hero in both states, made once, so a selection change hands out the
// same objects for every hero it did not touch.
const SELECTED = new Map(
  ALL_HEROES.map((hero) => [hero.key, { ...hero, selected: true }]),
);
const UNSELECTED = new Map(
  ALL_HEROES.map((hero) => [hero.key, { ...hero, selected: false }]),
);

/** The keys of the heroes a new visitor starts with: all of them. */
export function defaultSelection(): Set<string> {
  return new Set(
    ALL_HEROES.filter((hero) => hero.selected).map((hero) => hero.key),
  );
}

/** The roster, sorted by name, with `selected` set from the selection. */
export function heroesWithSelection(selection: ReadonlySet<string>): Hero[] {
  return ALL_HEROES.map(
    (hero) =>
      (selection.has(hero.key) ? SELECTED : UNSELECTED).get(hero.key) as Hero,
  );
}

export type SelectionAction =
  | { type: "TOGGLE_HERO"; key: string }
  | { type: "SET_ROLE_SELECTED"; role: HeroRole; selected: boolean }
  | { type: "SELECT_JUST_ROLE"; role: HeroRole }
  | { type: "SELECT_ALL" }
  | { type: "UNSELECT_ALL" }
  | { type: "SET_SELECTIONS"; selected: Set<string> }
  | {
      type: "RESTORE_SELECTIONS";
      selections: { key: string; selected: boolean }[];
    };

/**
 * The selected heroes, as a set of keys. Keys of heroes that do not exist
 * (removed since a preset or a saved selection was written) are never in it.
 */
export function selectionReducer(
  state: ReadonlySet<string>,
  action: SelectionAction,
): ReadonlySet<string> {
  switch (action.type) {
    case "TOGGLE_HERO": {
      if (!HERO_BY_KEY.has(action.key)) return state;
      const next = new Set(state);
      if (next.has(action.key)) next.delete(action.key);
      else next.add(action.key);
      return next;
    }
    case "SET_ROLE_SELECTED": {
      const next = new Set(state);
      for (const hero of ALL_HEROES) {
        if (hero.role !== action.role) continue;
        if (action.selected) next.add(hero.key);
        else next.delete(hero.key);
      }
      return next;
    }
    case "SELECT_JUST_ROLE":
      return new Set(
        ALL_HEROES.filter((hero) => hero.role === action.role).map(
          (hero) => hero.key,
        ),
      );
    case "SELECT_ALL":
      return new Set(HERO_BY_KEY.keys());
    case "UNSELECT_ALL":
      return new Set();
    case "SET_SELECTIONS":
      return new Set(
        [...action.selected].filter((key) => HERO_BY_KEY.has(key)),
      );
    case "RESTORE_SELECTIONS": {
      const next = new Set(state);
      for (const { key, selected } of action.selections) {
        if (!HERO_BY_KEY.has(key)) continue;
        if (selected) next.add(key);
        else next.delete(key);
      }
      return next;
    }
    default:
      return state;
  }
}

/** What is saved to localStorage: every hero, in or out. */
export function selectionToJson(
  selection: ReadonlySet<string>,
): { key: string; selected: boolean }[] {
  return ALL_HEROES.map((hero) => ({
    key: hero.key,
    selected: selection.has(hero.key),
  }));
}
