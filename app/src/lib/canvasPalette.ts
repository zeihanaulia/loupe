import { paneRegistry } from "./paneRegistry";
import { useDocuments } from "../store/documents";
import { editableTabForDoc, useWorkspace } from "../store/workspace";

/**
 * Loupe's canvas background palette (DESIGN-SYSTEM §6.6): seven light
 * colors plus two non-black darks — one shared source used by the
 * Inspector swatches and the canvas context menu.
 */
export const CANVAS_COLORS = [
  "#ffffff",
  "#fffce8",
  "#f8f9fa",
  "#f5faff",
  "#e6fcf5",
  "#fff0f6",
  "#e8e8ff",
  "#1c1c1e",
  "#26324a",
] as const;

/** Excalidraw's document default — what "Reset" restores. */
export const DEFAULT_CANVAS_COLOR = "#ffffff";

export function normalizeColor(color: string): string {
  return color.trim().toLowerCase();
}

export function isDefaultCanvasColor(color: string | undefined): boolean {
  return normalizeColor(color ?? DEFAULT_CANVAS_COLOR) === DEFAULT_CANVAS_COLOR;
}

/** Next color in the palette (wraps around) — context-menu cycling. */
export function nextBackgroundColor(current: string | undefined): string {
  const cur = normalizeColor(current ?? DEFAULT_CANVAS_COLOR);
  const idx = CANVAS_COLORS.findIndex((c) => c === cur);
  return CANVAS_COLORS[(idx + 1) % CANVAS_COLORS.length];
}

/**
 * Push a new canvas background through the real Excalidraw → document
 * pipeline: updateScene repaints the pane immediately, applyChange makes
 * the change persistent (idempotent when Excalidraw also emits onChange).
 */
export function setCanvasBackground(
  tabId: string,
  docId: string,
  color: string,
): void {
  if (editableTabForDoc(useWorkspace.getState().tabs, docId) !== tabId) return;
  const viewId = `view_${tabId}`;
  paneRegistry.get(viewId)?.api.updateScene({
    appState: { viewBackgroundColor: color },
  });
  const doc = useDocuments.getState().docs[docId];
  if (!doc) return;
  useDocuments.getState().applyChange(docId, {
    viewId,
    elements: doc.elements,
    appState: { ...doc.appState, viewBackgroundColor: color },
    files: doc.files,
  });
  // Background changes are explicit user actions — commit synchronously so
  // the dirty flag, context-menu label, and other views update immediately.
  useDocuments.getState().flush(docId);
}
