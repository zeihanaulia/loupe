import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

/**
 * Live registry of mounted Excalidraw instances keyed by viewId
 * (`view_${tabId}`). Lets the Inspector drive the active pane through the
 * real Excalidraw API (updateScene → onChange → document store).
 */
export const paneRegistry = new Map<
  string,
  { api: ExcalidrawImperativeAPI; viewId: string }
>();

const listeners = new Set<() => void>();

export function subscribePanes(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function registerPane(viewId: string, api: ExcalidrawImperativeAPI): void {
  paneRegistry.set(viewId, { api, viewId });
  listeners.forEach((listener) => listener());
}

export function unregisterPane(viewId: string): void {
  paneRegistry.delete(viewId);
  listeners.forEach((listener) => listener());
}
