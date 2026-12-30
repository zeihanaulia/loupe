/**
 * Central application actions — shared by toolbar, keyboard shortcuts,
 * native menu events, and drag-and-drop.
 */
import { CaptureUpdateAction, convertToExcalidrawElements, exportToBlob, exportToSvg, viewportCoordsToSceneCoords } from "@excalidraw/excalidraw";
import { platform } from "../lib/platform";
import { useDocuments } from "../store/documents";
import { editableTabForDoc, useWorkspace } from "../store/workspace";
import { paneRegistry } from "./paneRegistry";
import { sanitizeAssetSvg } from "./assetSvg";
import { fileNameOf } from "./excalidrawIO";
import type { DataURL } from "@excalidraw/excalidraw/types";
import type { ExcalidrawLinearElement, FileId } from "@excalidraw/excalidraw/element/types";
import { useInspector as useInspectorStore } from "../store/inspector";
import { useAppearance, type AppearanceMode } from "../store/appearance";
import type { SplitOrientation } from "../types";
import type { GeneralShapeType } from "./generalShapes";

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

/**
 * True rename of the active document's file: the file MOVES on disk (no
 * duplicate left behind), collisions and cross-format targets are refused
 * with a visible error, drafts and recents follow the document. Content and
 * dirty state are untouched — this is not Save As.
 */
export async function renameActiveDoc(rawName: string): Promise<boolean> {
  const ws = useWorkspace.getState();
  const group = ws.groups.find((g) => g.id === ws.activeGroupId);
  const tabId = group?.activeTabId;
  const docId = tabId ? ws.tabs[tabId]?.docId : null;
  const docs = useDocuments.getState().docs;
  const doc = docId ? docs[docId] : null;
  if (!docId || !doc?.path) return false;
  const name = rawName.trim();
  if (!name) return false;
  const dot = doc.name.lastIndexOf(".");
  const ext = dot > 0 ? doc.name.slice(dot) : "";
  const next = name.endsWith(ext) ? name : name + ext;
  if (next === doc.name) return false;
  const oldPath = doc.path;
  const dir = oldPath.slice(0, oldPath.lastIndexOf("/") + 1);
  const destination = dir + next;
  if (destination === oldPath) return false;
  if (Object.values(docs).some((d) => d.id !== docId && d.path === destination)) {
    useDocuments.setState({ error: "Rename failed: destination is already open in another document." });
    return false;
  }
  try {
    await platform.rename(oldPath, destination);
    // Drafts follow the document: drop the old key, mirror dirty content.
    await platform.draftDelete(oldPath);
    if (doc.dirty) await platform.draftSave(destination, doc.json);
    // Recents: remove the stale path, publish the new one.
    await platform.removeRecentFile(oldPath);
    await platform.addRecentFile(destination);
    useDocuments.setState({
      docs: {
        ...useDocuments.getState().docs,
        [docId]: { ...doc, path: destination, name: fileNameOf(destination) },
      },
    });
    return true;
  } catch (err) {
    useDocuments.setState({
      error: `Rename failed: ${err instanceof Error ? err.message : String(err)}`,
    });
    return false;
  }
}

type SelectionStylePatch = Partial<{
  strokeColor: string;
  backgroundColor: string;
  strokeWidth: number;
  opacity: number;
  strokeStyle: "solid" | "dashed";
  startArrowhead: "none" | "arrow";
  endArrowhead: "none" | "arrow";
  width: number;
  height: number;
}>;

/**
 * Apply a style patch to the pane's current selection through the Excalidraw
 * API. Only runs for editable Excalidraw views; edits flow through the normal
 * onChange pipeline into the document session.
 */
export function applySelectionStyle(tabId: string, patch: SelectionStylePatch): void {
  const ws = useWorkspace.getState();
  const docId = ws.tabs[tabId]?.docId;
  if (!docId || editableTabForDoc(ws.tabs, docId) !== tabId) return;
  if (useDocuments.getState().docs[docId]?.formatId !== "excalidraw") return;
  const api = paneRegistry.get(`view_${tabId}`)?.api;
  if (!api) return;
  const ids = new Set(useInspectorStore.getState().selections[tabId]?.ids ?? []);
  if (!ids.size) return;
  const sized = patch.width !== undefined || patch.height !== undefined;
  const elements = api
    .getSceneElements()
    .map((el) => {
      if (!ids.has(el.id)) return el;
      const next = { ...el, ...patch } as typeof el;
      if (sized && (el.type === "line" || el.type === "arrow" || el.type === "text")) {
        // Resizing linear/text elements via width/height corrupts geometry;
        // only container shapes accept direct size patches.
        const { width: _w, height: _h, ...rest } = next as typeof el & Record<string, unknown>;
        void _w; void _h;
        return rest as typeof el;
      }
      return next;
    });
  api.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
}

/** Update page-level view state (grid) for the pane's scene. */
export function applyPageState(
  tabId: string,
  page: { gridModeEnabled?: boolean; gridSize?: number },
): void {
  const ws = useWorkspace.getState();
  const docId = ws.tabs[tabId]?.docId;
  if (!docId || editableTabForDoc(ws.tabs, docId) !== tabId) return;
  if (useDocuments.getState().docs[docId]?.formatId !== "excalidraw") return;
  const api = paneRegistry.get(`view_${tabId}`)?.api;
  if (!api) return;
  api.updateScene({
    appState: {
      gridModeEnabled: page.gridModeEnabled,
      gridSize: page.gridSize,
    } as never,
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
}

/** Insert an editable native shape into an editable Excalidraw view. */
export function insertGeneralShape(type: GeneralShapeType, drop?: { tabId: string; clientX: number; clientY: number }): void {
  const ws = useWorkspace.getState();
  const tabId = drop?.tabId ?? ws.groups.find((group) => group.id === ws.activeGroupId)?.activeTabId;
  const docId = tabId ? ws.tabs[tabId]?.docId : undefined;
  if (!tabId || !docId || editableTabForDoc(ws.tabs, docId) !== tabId ||
      !ws.groups.some((group) => group.activeTabId === tabId) ||
      useDocuments.getState().docs[docId]?.formatId !== "excalidraw") return;
  const api = paneRegistry.get(`view_${tabId}`)?.api;
  const pane = Array.from(document.querySelectorAll<HTMLElement>(".pane")).find((item) => item.dataset.tab === tabId);
  if (!api || !pane) return;
  const state = api.getAppState();
  const rect = pane.getBoundingClientRect();
  const position = drop ? viewportCoordsToSceneCoords(drop, state) :
    { x: rect.width / (2 * state.zoom.value) - state.scrollX, y: rect.height / (2 * state.zoom.value) - state.scrollY };
  const linear = type === "line" || type === "arrow";
  const [element] = convertToExcalidrawElements([type === "text"
    ? { type: "text", text: "Text", x: position.x, y: position.y }
    : type === "rounded-rectangle"
    ? { type: "rectangle", x: position.x - 60, y: position.y - 40, width: 120, height: 80, roundness: { type: 3 } }
    : linear
    ? { type, x: position.x - 60, y: position.y, width: 120, height: 0,
        points: [[0, 0], [120, 0]] as unknown as ExcalidrawLinearElement["points"],
        endArrowhead: type === "arrow" ? "arrow" : null }
    : { type, x: position.x - 60, y: position.y - 40, width: 120, height: 80 }]);
  const centered = type === "text" ? { ...element, x: position.x - element.width / 2, y: position.y - element.height / 2 } : element;
  api.updateScene({ elements: [...api.getSceneElements(), centered], captureUpdate: CaptureUpdateAction.IMMEDIATELY });
}

/** Import a local SVG as a self-contained Excalidraw image. */
export async function importSvgAsset(source?: string, drop?: { tabId: string; clientX: number; clientY: number }): Promise<void> {
  const ws = useWorkspace.getState();
  const group = ws.groups.find((g) => g.id === ws.activeGroupId);
  const tabId = drop?.tabId ?? group?.activeTabId;
  const docId = tabId ? ws.tabs[tabId]?.docId : undefined;
  if (!tabId || !docId || editableTabForDoc(ws.tabs, docId) !== tabId) return;
  if (drop && !ws.groups.some((g) => g.activeTabId === tabId)) return;
  // Assets are an Excalidraw capability; give visible feedback instead of a
  // silent no-op (e.g. the always-enabled File ▸ Import SVG menu on Mermaid).
  if (useDocuments.getState().docs[docId]?.formatId !== "excalidraw") {
    useDocuments.setState({ error: "SVG import is only available for Excalidraw documents." });
    return;
  }
  try {
    if (source === undefined) {
      const paths = await platform.openFileDialog({ extensions: ["svg"] });
      if (!paths?.length) return;
      const info = await platform.fileInfo(paths[0]);
      if (!info || info.size > 1_000_000) throw new Error("SVG is missing or exceeds the size limit.");
      source = await platform.readText(paths[0]);
    }
    const clean = sanitizeAssetSvg(source);
    const current = useWorkspace.getState();
    if (current.tabs[tabId]?.docId !== docId || editableTabForDoc(current.tabs, docId) !== tabId ||
        (drop && !current.groups.some((g) => g.activeTabId === tabId)) ||
        useDocuments.getState().docs[docId]?.formatId !== "excalidraw") {
      throw new Error("The editable view changed during import.");
    }
    const api = paneRegistry.get(`view_${tabId}`)?.api;
    const pane = Array.from(document.querySelectorAll<HTMLElement>(".pane")).find((p) => p.dataset.tab === tabId);
    if (!api || !pane) throw new Error("The editor is no longer available.");
    const state = api.getAppState();
    const rect = pane.getBoundingClientRect();
    const size = 120;
    const position = drop
      ? viewportCoordsToSceneCoords(drop, state)
      : { x: rect.width / (2 * state.zoom.value) - state.scrollX, y: rect.height / (2 * state.zoom.value) - state.scrollY };
    const id = crypto.randomUUID().replaceAll("-", "") as FileId;
    const bytes = new TextEncoder().encode(clean);
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const dataURL = `data:image/svg+xml;base64,${btoa(binary)}` as DataURL;
    const [element] = convertToExcalidrawElements([{
      type: "image",
      fileId: id,
      x: position.x - size / 2,
      y: position.y - size / 2,
      width: size,
      height: size,
      status: "saved",
    }]);
    api.addFiles([{ id, mimeType: "image/svg+xml", dataURL, created: Date.now() }]);
    api.updateScene({ elements: [...api.getSceneElements(), element], captureUpdate: CaptureUpdateAction.IMMEDIATELY });
  } catch (err) {
    useDocuments.setState({ error: `SVG import failed: ${String(err)}` });
  }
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
  useDocuments.getState().flush(tab.docId);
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
  if (doc.formatId !== "excalidraw") {
    useDocuments.setState({ error: "PNG/SVG export is only available for Excalidraw documents." });
    return;
  }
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
    case "import-svg-asset":
      void importSvgAsset();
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
