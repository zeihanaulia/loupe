/**
 * Central application actions — shared by toolbar, keyboard shortcuts,
 * native menu events, and drag-and-drop.
 */
import { exportToBlob, exportToSvg } from "@excalidraw/excalidraw";
import { platform } from "../lib/platform";
import { useDocuments } from "../store/documents";
import { useWorkspace } from "../store/workspace";
import { useInspector as useInspectorStore } from "../store/inspector";
import { useAppearance, type AppearanceMode } from "../store/appearance";
import type { SplitOrientation } from "../types";

function activeDocId(): string | null {
  const ws = useWorkspace.getState();
  const g = ws.groups.find((x) => x.id === ws.activeGroupId) ?? ws.groups[0];
  if (!g?.activeTabId) return null;
  return ws.tabs[g.activeTabId]?.docId ?? null;
}

export function activeDoc() {
  const id = activeDocId();
  return id ? useDocuments.getState().docs[id] ?? null : null;
}

export async function openPaths(paths: string[]): Promise<void> {
  const docs = useDocuments.getState();
  for (const path of paths) {
    await docs.openPath(path);
  }
}

export async function openFileDialog(): Promise<void> {
  const paths = await platform.openFileDialog();
  if (paths?.length) await openPaths(paths);
}

export async function saveActive(): Promise<void> {
  const id = activeDocId();
  if (id) await useDocuments.getState().save(id);
}

export async function saveAsActive(): Promise<void> {
  const id = activeDocId();
  const doc = id ? useDocuments.getState().docs[id] : null;
  if (!id || !doc) return;
  const path = await platform.saveFileDialog(doc.name);
  if (path) await useDocuments.getState().saveAs(id, path);
}

export async function closeActiveTab(): Promise<void> {
  const ws = useWorkspace.getState();
  const g = ws.groups.find((x) => x.id === ws.activeGroupId) ?? ws.groups[0];
  if (!g?.activeTabId) return;
  await closeTabById(g.activeTabId);
}

/** Close every tab in a group except `keepTabId` (context menu: Close Others). */
export async function closeOtherTabs(
  groupId: string,
  keepTabId: string,
): Promise<void> {
  const ws = useWorkspace.getState();
  const g = ws.groups.find((x) => x.id === groupId);
  if (!g) return;
  for (const id of g.tabIds.filter((t) => t !== keepTabId)) {
    await closeTabById(id);
  }
}

export function revealInFinder(path: string): void {
  void platform.revealInFinder(path);
}

/**
 * Close one tab. The backing document is only closed (with unsaved-change
 * confirmation) when this was its last view — split views share documents.
 */
export async function closeTabById(tabId: string): Promise<void> {
  const ws = useWorkspace.getState();
  const tab = ws.tabs[tabId];
  if (!tab) return;
  const otherViews = Object.values(ws.tabs).some(
    (t) => t.docId === tab.docId && t.id !== tabId,
  );
  if (!otherViews) {
    await useDocuments.getState().closeDoc(tab.docId);
    if (useDocuments.getState().docs[tab.docId]) return; // save cancelled
  }
  useWorkspace.getState().closeTab(tabId);
}

export function splitActive(orientation: SplitOrientation): void {
  useWorkspace.getState().split(orientation);
}

export function closeActiveGroup(): void {
  const ws = useWorkspace.getState();
  useWorkspace.getState().closeGroup(ws.activeGroupId);
}

export function nextTab(delta: number): void {
  useWorkspace.getState().nextTab(delta);
}

export async function exportActive(fmt: "png" | "svg"): Promise<void> {
  const doc = activeDoc();
  if (!doc) return;
  const baseName = doc.name.replace(/\.excalidraw$/i, "");
  try {
    if (fmt === "png") {
      const blob = await exportToBlob({
        elements: doc.elements,
        appState: {
          ...doc.appState,
          exportBackground: true,
          viewBackgroundColor: doc.appState.viewBackgroundColor ?? "#ffffff",
        },
        files: doc.files,
        mimeType: "image/png",
      });
      const buf = new Uint8Array(await blob.arrayBuffer());
      const path = await platform.saveFileDialog(`${baseName}.png`);
      if (path) await platform.saveBytesAtomic(path, buf);
    } else {
      const svg = await exportToSvg({
        elements: doc.elements,
        appState: {
          ...doc.appState,
          exportBackground: true,
          viewBackgroundColor: doc.appState.viewBackgroundColor ?? "#ffffff",
        },
        files: doc.files,
      });
      const text = new XMLSerializer().serializeToString(svg);
      const path = await platform.saveFileDialog(`${baseName}.svg`);
      if (path) {
        await platform.saveBytesAtomic(path, new TextEncoder().encode(text));
      }
    }
  } catch (err) {
    useDocuments.getState().clearError();
    useDocuments.setState({ error: `Export failed: ${String(err)}` });
  }
}

/** Native menu events (and browser fallback shortcuts) dispatch here. */
export function runMenuAction(id: string): void {
  switch (id) {
    case "open":
      void openFileDialog();
      break;
    case "save":
      void saveActive();
      break;
    case "save-as":
      void saveAsActive();
      break;
    case "close-tab":
      void closeActiveTab();
      break;
    case "close-group":
      closeActiveGroup();
      break;
    case "split-h":
      splitActive("horizontal");
      break;
    case "split-v":
      splitActive("vertical");
      break;
    case "next-tab":
      nextTab(1);
      break;
    case "prev-tab":
      nextTab(-1);
      break;
    case "export-png":
      void exportActive("png");
      break;
    case "export-svg":
      void exportActive("svg");
      break;
    case "toggle-inspector":
      useInspectorStore.getState().toggle();
      break;
    case "appearance-system":
    case "appearance-light":
    case "appearance-dark":
      useAppearance
        .getState()
        .setMode(id.replace("appearance-", "") as AppearanceMode);
      break;
    default:
      if (id.startsWith("recent:")) void openPaths([id.slice("recent:".length)]);
  }
}
