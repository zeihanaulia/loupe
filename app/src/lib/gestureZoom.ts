import type { AppState } from "@excalidraw/excalidraw/types";
import { paneRegistry } from "./paneRegistry";

/** Route Safari/WKWebView trackpad gestures to one canvas, not every mounted editor. */
export function installGestureZoom(): () => void {
  let gesture: {
    api: NonNullable<ReturnType<typeof paneRegistry.get>>["api"];
    zoom: number;
    scrollX: number;
    scrollY: number;
    x: number;
    y: number;
  } | null = null;

  const handler = (event: Event) => {
    const e = event as Event & { scale?: number; clientX?: number; clientY?: number };
    if (event.type === "gesturestart") {
      const target = event.target instanceof Element ? event.target : null;
      const point = Number.isFinite(e.clientX) && Number.isFinite(e.clientY)
        ? document.elementFromPoint(e.clientX!, e.clientY!)
        : null;
      const pane = (target?.closest(".pane.active") ?? point?.closest(".pane.active")) as HTMLElement | null;
      const tabId = pane?.dataset.tab;
      const api = tabId ? paneRegistry.get(`view_${tabId}`)?.api : undefined;
      if (!pane || !api) return;
      const state = api.getAppState();
      const rect = pane.getBoundingClientRect();
      gesture = {
        api,
        zoom: state.zoom.value,
        scrollX: state.scrollX,
        scrollY: state.scrollY,
        x: Number.isFinite(e.clientX) ? e.clientX! - rect.left : rect.width / 2,
        y: Number.isFinite(e.clientY) ? e.clientY! - rect.top : rect.height / 2,
      };
    }
    if (!gesture) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.type === "gesturechange" && typeof e.scale === "number" && Number.isFinite(e.scale) && e.scale > 0) {
      const zoom = Math.max(0.1, Math.min(30, gesture.zoom * e.scale));
      gesture.api.updateScene({
        appState: {
          zoom: { value: zoom } as AppState["zoom"],
          scrollX: gesture.scrollX + gesture.x / zoom - gesture.x / gesture.zoom,
          scrollY: gesture.scrollY + gesture.y / zoom - gesture.y / gesture.zoom,
        },
      });
    }
    if (event.type === "gestureend") gesture = null;
  };

  for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
    document.addEventListener(type, handler, { capture: true, passive: false });
  }
  return () => {
    for (const type of ["gesturestart", "gesturechange", "gestureend"]) {
      document.removeEventListener(type, handler, true);
    }
  };
}
