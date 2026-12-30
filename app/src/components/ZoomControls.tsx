import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { useDocuments } from "../store/documents";
import { useWorkspace } from "../store/workspace";
import { paneRegistry } from "../lib/paneRegistry";
import { useInspector } from "../store/inspector";
import { IconZoomFit, IconZoomIn, IconZoomOut } from "./icons";

/**
 * Compact bottom-right zoom controls (diagrams.net-style shell parity):
 * zoom out, live percentage, zoom in, fit-to-content. The percentage reads
 * the pane's real appState zoom reported through the inspector store, so it
 * always reflects the canvas — including trackpad and keyboard zooming.
 */
export function ZoomControls() {
  const activeGroupId = useWorkspace((s) => s.activeGroupId);
  const group = useWorkspace((s) => s.groups.find((g) => g.id === activeGroupId));
  const tabs = useWorkspace((s) => s.tabs);
  const tabId = group?.activeTabId ?? null;
  const docId = tabId ? tabs[tabId]?.docId ?? null : null;
  const formatId = useDocuments((s) => (docId ? s.docs[docId]?.formatId : undefined));
  const zoom = useInspector((s) => (tabId ? s.selections[tabId]?.zoom : undefined));

  // Scene engines only; Mermaid source panes have no canvas zoom.
  if (formatId !== "excalidraw" || tabId === null) return null;

  const percent = `${Math.round((zoom ?? 1) * 100)}%`;

  function withPane(action: (api: ExcalidrawImperativeAPI, pane: HTMLElement) => void) {
    const api = paneRegistry.get(`view_${tabId}`)?.api;
    const pane = Array.from(document.querySelectorAll<HTMLElement>(".pane")).find(
      (item) => item.dataset.tab === tabId,
    );
    if (api && pane) action(api, pane);
  }

  /** Center-anchored zoom: keep the viewport-center scene point fixed. */
  const centeredZoom = (z1: number) =>
    withPane((api, pane) => {
      const state = api.getAppState();
      const next = Math.min(30, Math.max(0.1, z1));
      const rect = pane.getBoundingClientRect();
      const kx = rect.left + rect.width / 2 - state.offsetLeft;
      const ky = rect.top + rect.height / 2 - state.offsetTop;
      const cx = kx / state.zoom.value - state.scrollX;
      const cy = ky / state.zoom.value - state.scrollY;
      api.updateScene({
        appState: { zoom: { value: next }, scrollX: kx / next - cx, scrollY: ky / next - cy } as never,
      });
    });

  return (
    <div className="zoom-controls" role="group" aria-label="Zoom controls">
      <button className="shell-zoom-button" aria-label="Zoom out" title="Zoom out" onClick={() => centeredZoom((zoom ?? 1) / 1.2)}>
        <IconZoomOut />
      </button>
      <button
        className="shell-zoom-value"
        aria-label={`Zoom ${percent}, reset to 100%`}
        title="Reset zoom to 100%"
        onClick={() => centeredZoom(1)}
      >
        {percent}
      </button>
      <button className="shell-zoom-button" aria-label="Zoom in" title="Zoom in" onClick={() => centeredZoom((zoom ?? 1) * 1.2)}>
        <IconZoomIn />
      </button>
      <button
        className="shell-zoom-button"
        aria-label="Zoom to fit"
        title="Zoom to fit (Shift+1)"
        onClick={() =>
          withPane((api) => {
            const elements = api.getSceneElements();
            if (elements.length) {
              api.scrollToContent(elements, { fitToViewport: true, viewportZoomFactor: 0.9 });
            } else {
              centeredZoom(1);
            }
          })
        }
      >
        <IconZoomFit />
      </button>
    </div>
  );
}
