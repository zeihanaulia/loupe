import { create } from "zustand";
import type { AppState } from "@excalidraw/excalidraw/types";

/** Per-tab selection/zoom snapshot reported by each Excalidraw pane. */
export interface PaneSelection {
  ids: string[];
  zoom: number | null;
}

interface InspectorStore {
  visible: boolean;
  /** key = tabId (viewId is `view_${tabId}` — deterministic). */
  selections: Record<string, PaneSelection>;
  toggle(): void;
  setVisible(v: boolean): void;
  setSelection(tabId: string, sel: PaneSelection): void;
  clearSelection(tabId: string): void;
}

function toZoomNum(zoom: unknown): number | null {
  if (typeof zoom === "number") return zoom;
  if (Array.isArray(zoom) && typeof zoom[0] === "number") return zoom[0];
  const z = zoom as { value?: unknown } | null;
  if (z && typeof z === "object" && typeof z.value === "number") return z.value;
  return null;
}

export const useInspector = create<InspectorStore>((set, get) => ({
  visible: false,
  selections: {},
  toggle: () => set({ visible: !get().visible }),
  setVisible: (v) => set({ visible: v }),
  setSelection: (tabId, sel) => {
    const prev = get().selections[tabId];
    const same =
      prev &&
      prev.zoom === sel.zoom &&
      prev.ids.length === sel.ids.length &&
      [...prev.ids].sort().join("\u0000") === [...sel.ids].sort().join("\u0000");
    if (same) return;
    set({ selections: { ...get().selections, [tabId]: sel } });
  },
  clearSelection: (tabId) => {
    const s = get().selections;
    if (!(tabId in s)) return;
    const next = { ...s };
    delete next[tabId];
    set({ selections: next });
  },
}));

/** Called from every pane's onChange — cheap (skips when unchanged). */
export function reportPaneSelection(
  tabId: string,
  appState: Pick<AppState, "selectedElementIds" | "zoom">,
): void {
  useInspector.getState().setSelection(tabId, {
    ids: Object.keys(appState.selectedElementIds ?? {}),
    zoom: toZoomNum(appState.zoom),
  });
}
