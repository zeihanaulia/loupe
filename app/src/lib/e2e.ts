/**
 * Browser-only test hooks for Playwright. Never active in the Tauri build
 * (isTauri is true there), so shipped apps are unaffected.
 */
import { isTauri, platform } from "./platform";
import { openPaths } from "./actions";
import { useDocuments } from "../store/documents";
import { useWorkspace } from "../store/workspace";
import { topicMeta, connectorMeta, mapMetaOf } from "../mindmap/types";
import { paneRegistry } from "./paneRegistry";

export function registerE2EHooks(): void {
  if (isTauri || typeof window === "undefined") return;

  window.__loupe = {
    openPaths: (paths) => void openPaths(paths),
    __seedFile: (path, contents) => platform.__seed?.(path, contents),
    __touchFile: (path) => platform.__touch?.(path),
    __emitFileOpened: () => {},
    __setPending: (paths) => {
      localStorage.setItem("loupe.pending", JSON.stringify(paths));
    },
    __queueOpenDialog: (paths) => {
      void import("./platform").then(({ __queueOpenDialogResult }) =>
        __queueOpenDialogResult(paths),
      );
    },
    /** Read-only introspection for assertions. */
    __state: () => {
      const ws = useWorkspace.getState();
      const activeTabId =
        ws.groups.find((g) => g.id === ws.activeGroupId)?.activeTabId ?? null;
      const api = activeTabId
        ? paneRegistry.get(`view_${activeTabId}`)?.api
        : undefined;
      const appState = api?.getAppState() as
        | { scrollX?: number; scrollY?: number; zoom?: { value?: number } }
        | undefined;
      return {
        viewFiles: api?.getFiles() ?? {},
        docs: Object.values(useDocuments.getState().docs).map((d) => {
          const topics = d.elements
            .map((el) => ({ el, meta: topicMeta(el) }))
            .filter((t) => t.meta && t.el.type === "rectangle");
          const connectors = d.elements.filter((el) => connectorMeta(el));
          const labels = d.elements
            .filter((el) => el.type === "text")
            .map((el) => (el as unknown as { text: string }).text);
          const direction = topics.length
            ? mapMetaOf(d.elements)?.direction ?? null
            : null;
          return {
            name: d.name,
            path: d.path,
            dirty: d.dirty,
            elements: d.elements.length,
            plainRects: d.elements.filter(
              (el) => el.type === "rectangle" && !topicMeta(el),
            ).length,
            mindmap: topics.length
              ? {
                  topics: topics.length,
                  connectors: connectors.length,
                  direction,
                  labels,
                  arrows: connectors.map((el) => ({
                    x: el.x,
                    y: el.y,
                    width: el.width,
                    height: el.height,
                  })),
                  rects: topics.map((t) => ({
                    topicId: t.meta!.topicId,
                    parentId: t.meta!.parentId,
                    x: t.el.x,
                    y: t.el.y,
                    width: t.el.width,
                    height: t.el.height,
                    collapsed: t.meta!.collapsed,
                  })),
                }
              : null,
          };
        }),
        tabs: Object.values(ws.tabs).length,
        groups: ws.groups.map((g) => ({
          id: g.id,
          tabs: g.tabIds.length,
          active: g.activeTabId,
        })),
        view: api
          ? {
              scrollX: appState?.scrollX ?? 0,
              scrollY: appState?.scrollY ?? 0,
              zoom: appState?.zoom?.value ?? 1,
            }
          : null,
      };
    },
  };
}
