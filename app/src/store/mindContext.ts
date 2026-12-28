import { create } from "zustand";

/**
 * The "active topic" — Loupe's own mind-map focus, independent of
 * Excalidraw's selection state.
 *
 * Why not Excalidraw's selection? Driving `selectedElementIds` through
 * `updateScene` — and dispatching synthetic pointer events — both trigger an
 * Excalidraw internal path that OPENS ITS MAIN MENU (bisected empirically).
 * Real user clicks don't, because their trusted event sequence differs.
 *
 * Sync rule: the store adopts Excalidraw's selection only when it CHANGES
 * (`lastSyncedKey`), so a structural command that sets the active topic right
 * after a user click is not overwritten by the unchanged (stale) selection on
 * the next onChange.
 */
interface MindContext {
  activeTopicId: string | null;
  lastSyncedKey: string;
  setActive(topicId: string | null): void;
  /** Called on every scene change with the current selection topic ids. */
  syncFromSelection(topicIds: string[]): void;
  reset(): void;
}

export const useMindContext = create<MindContext>((set, get) => ({
  activeTopicId: null,
  lastSyncedKey: "",

  setActive: (topicId) => set({ activeTopicId: topicId }),

  syncFromSelection: (topicIds) => {
    const key = topicIds.join(",");
    if (key === get().lastSyncedKey) return; // selection unchanged → keep focus
    set({
      lastSyncedKey: key,
      activeTopicId: topicIds.length === 1 ? topicIds[0] : null,
    });
  },

  reset: () => set({ activeTopicId: null, lastSyncedKey: "" }),
}));
