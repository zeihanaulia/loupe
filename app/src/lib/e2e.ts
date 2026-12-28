/**
 * Browser-only test hooks for Playwright. Never active in the Tauri build
 * (isTauri is true there), so shipped apps are unaffected.
 */
import { isTauri, platform } from "./platform";
import { openPaths } from "./actions";
import { useDocuments } from "../store/documents";
import { useWorkspace } from "../store/workspace";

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
    /** Read-only introspection for assertions. */
    __state: () => ({
      docs: Object.values(useDocuments.getState().docs).map((d) => ({
        name: d.name,
        path: d.path,
        dirty: d.dirty,
        elements: d.elements.length,
      })),
      tabs: Object.values(useWorkspace.getState().tabs).length,
      groups: useWorkspace.getState().groups.map((g) => ({
        id: g.id,
        tabs: g.tabIds.length,
        active: g.activeTabId,
      })),
    }),
  };
}
