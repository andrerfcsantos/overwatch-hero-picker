"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { track } from "@/lib/analytics";
import { Hero, HeroRole } from "@/types/hero";
import { setJsonToLS, getJsonFromLS } from "@/lib/localStorage";
import {
  defaultSelection,
  heroesWithSelection,
  selectionReducer,
  selectionToJson,
} from "@/lib/heroSelection";
import { tryDecodeShare } from "@/lib/share/codec";
import { PickerPreset } from "@/lib/share/types";
import { readShareParam, stripShareParam } from "@/lib/share/urls";
import { useDebouncedWrite } from "@/hooks/useDebouncedWrite";
import { mayCarryRoomKeys } from "@/lib/overlayPath";

interface HeroContextValue {
  heroes: Hero[];
  getByRole: (role: HeroRole) => Hero[];
  getSelected: () => Hero[];
  getSelectedByRole: (role: HeroRole) => Hero[];
  getHeroSelected: (key: string) => boolean;
  toggleHero: (key: string) => void;
  selectByRole: (role: HeroRole) => void;
  unselectByRole: (role: HeroRole) => void;
  selectJustRole: (role: HeroRole) => void;
  selectAll: () => void;
  unselectAll: () => void;
  /** Replaces the whole selection at once, as applying a preset does. */
  setSelected: (keys: string[]) => void;
  /** Options that came with a shared preset on this page load, if any. */
  sharedPreset: PickerPreset | null;
  /** True while the shared-preset notice should be shown. */
  sharedPresetApplied: boolean;
  /** Puts back the filters the shared preset replaced. */
  undoSharedPreset: () => void;
  /** Hides the shared-preset notice without changing the filters. */
  dismissSharedPreset: () => void;
}

const HeroContext = createContext<HeroContextValue | null>(null);

/**
 * Saved on a short delay: a few quick clicks on heroes are one write, not
 * one each. The hook writes what is held when the page goes away.
 */
function saveSelection(selection: ReadonlySet<string>) {
  try {
    setJsonToLS("selectedHeroes", selectionToJson(selection));
  } catch {
    // Storage can be full or blocked; the selection still works this visit.
  }
}

export function HeroProvider({ children }: { children: React.ReactNode }) {
  const [selection, dispatch] = useReducer(
    selectionReducer,
    undefined,
    defaultSelection,
  );
  /**
   * State, not a ref, so the persist effect below first sees it true in the
   * same render as the restored selection.
   */
  const [hydrated, setHydrated] = useState(false);
  /**
   * Set when the selection was just read from storage (or there was nothing
   * there), so it is not written back: that write would land 300 ms later and
   * could undo an edit another tab saved in the meantime.
   */
  const restoredFromStorage = useRef(false);
  const [sharedPreset, setSharedPreset] = useState<PickerPreset | null>(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const replacedSelections = useRef<{ key: string; selected: boolean }[]>([]);

  // Restore from localStorage on mount, unless the URL carries a shared preset.
  // This is the only place the URL is read, so no other component can race it.
  useEffect(() => {
    const saved =
      getJsonFromLS<{ key: string; selected: boolean }[]>("selectedHeroes");
    const raw = readShareParam(window.location.search);
    const shared = tryDecodeShare(raw);

    // An overlay or companion link mistyped onto the site carries a payload
    // too, and must not replace the picker's saved selection.
    const overlayLink = mayCarryRoomKeys(
      window.location.pathname,
      window.location.search,
    );

    if (shared.ok && shared.payload.kind === "picker-preset" && !overlayLink) {
      replacedSelections.current = Array.isArray(saved) ? saved : [];
      dispatch({
        type: "SET_SELECTIONS",
        selected: new Set(shared.payload.picker.selected),
      });
      // oxlint-disable-next-line react-hooks/set-state-in-effect -- localStorage and the URL are only read after mount
      setSharedPreset(shared.payload.picker);
      setNoticeOpen(true);
      stripShareParam();
      track("shared_link_opened", { share_type: "picker_preset", valid: true });
    } else {
      if (raw && !shared.ok && window.location.pathname === "/") {
        // Broken links elsewhere are reported by the page that renders the
        // error; this provider mounts everywhere, so it only speaks for "/".
        track("shared_link_opened", {
          share_type: "unknown",
          valid: false,
          invalid_reason: shared.reason,
        });
      }
      // Hydrating always re-runs the persist effect below, which clears this.
      restoredFromStorage.current = true;
      if (saved && Array.isArray(saved)) {
        dispatch({ type: "RESTORE_SELECTIONS", selections: saved });
      }
    }

    // oxlint-disable-next-line react-hooks/set-state-in-effect -- localStorage and the URL are only read after mount
    setHydrated(true);
  }, []);

  const undoSharedPreset = useCallback(() => {
    // Reset to the app default first: heroes that did not exist when the saved
    // selection was written are not in it, and default to selected.
    dispatch({ type: "SELECT_ALL" });
    dispatch({
      type: "RESTORE_SELECTIONS",
      selections: replacedSelections.current,
    });
    setNoticeOpen(false);
  }, []);

  const dismissSharedPreset = useCallback(() => setNoticeOpen(false), []);

  // Persist to localStorage on changes (skip initial render)
  const persist = useDebouncedWrite(saveSelection);
  useEffect(() => {
    if (!hydrated) return;
    if (restoredFromStorage.current) {
      restoredFromStorage.current = false;
      return;
    }
    persist(selection);
  }, [selection, hydrated, persist]);

  // Sorted once, at module scope; only `selected` follows the selection.
  const heroes = useMemo(() => heroesWithSelection(selection), [selection]);

  const getByRole = useCallback(
    (role: HeroRole) => heroes.filter((h) => h.role === role),
    [heroes],
  );

  const getSelected = useCallback(
    () => heroes.filter((h) => h.selected),
    [heroes],
  );

  const getSelectedByRole = useCallback(
    (role: HeroRole) => heroes.filter((h) => h.role === role && h.selected),
    [heroes],
  );

  const getHeroSelected = useCallback(
    (key: string) => selection.has(key),
    [selection],
  );

  const toggleHero = useCallback(
    (key: string) => dispatch({ type: "TOGGLE_HERO", key }),
    [],
  );

  const selectByRole = useCallback(
    (role: HeroRole) =>
      dispatch({ type: "SET_ROLE_SELECTED", role, selected: true }),
    [],
  );

  const unselectByRole = useCallback(
    (role: HeroRole) =>
      dispatch({ type: "SET_ROLE_SELECTED", role, selected: false }),
    [],
  );

  const selectJustRole = useCallback(
    (role: HeroRole) => dispatch({ type: "SELECT_JUST_ROLE", role }),
    [],
  );

  const selectAll = useCallback(() => dispatch({ type: "SELECT_ALL" }), []);

  const unselectAll = useCallback(() => dispatch({ type: "UNSELECT_ALL" }), []);

  const setSelected = useCallback(
    (keys: string[]) =>
      dispatch({ type: "SET_SELECTIONS", selected: new Set(keys) }),
    [],
  );

  const value = useMemo(
    () => ({
      heroes,
      getByRole,
      getSelected,
      getSelectedByRole,
      getHeroSelected,
      toggleHero,
      selectByRole,
      unselectByRole,
      selectJustRole,
      selectAll,
      unselectAll,
      setSelected,
      sharedPreset,
      sharedPresetApplied: noticeOpen,
      undoSharedPreset,
      dismissSharedPreset,
    }),
    [
      heroes,
      getByRole,
      getSelected,
      getSelectedByRole,
      getHeroSelected,
      toggleHero,
      selectByRole,
      unselectByRole,
      selectJustRole,
      selectAll,
      unselectAll,
      setSelected,
      sharedPreset,
      noticeOpen,
      undoSharedPreset,
      dismissSharedPreset,
    ],
  );

  return <HeroContext.Provider value={value}>{children}</HeroContext.Provider>;
}

export function useHeroes() {
  const context = useContext(HeroContext);
  if (!context) throw new Error("useHeroes must be used within HeroProvider");
  return context;
}
