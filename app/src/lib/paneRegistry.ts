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

export function registerPane(viewId: string, api: ExcalidrawImperativeAPI): void {
  paneRegistry.set(viewId, { api, viewId });
}

export function unregisterPane(viewId: string): void {
  paneRegistry.delete(viewId);
}
