import { useEffect, useRef, useState } from "react";
import { CaptureUpdateAction, Excalidraw, MainMenu } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI, AppState } from "@excalidraw/excalidraw/types";
import { reportPaneSelection, useInspector } from "../store/inspector";
import { MindMapControls } from "./MindMapControls";
import { QuickConnect, type ConnectAnchor } from "./QuickConnect";
import { isConnectable } from "../lib/quickConnect";
import { useContextMenu } from "../store/contextMenu";
import { useAppearance, appearanceLabel } from "../store/appearance";
import { registerPane, unregisterPane } from "../lib/paneRegistry";
import { saveActive, saveAsActive, exportActive } from "../lib/actions";
import { platform } from "../lib/platform";
import { useDocuments } from "../store/documents";
import { editableTabForDoc, useWorkspace } from "../store/workspace";
import { askText } from "../store/promptStore";
import {
  addChild,
  addSibling,
  buildAll,
  createMindMap,
  deleteBranch,
  exportOutline,
  getMapMeta,
  importOutline,
  recolorBranch,
  scheduleMindmapTick,
  setDirection,
  setStrategy,
  setTopicDecorations,
  syncMindContext,
  toggleCollapse,
  currentTopicId,
  topicAtPoint,
} from "../mindmap";
import { useMindContext } from "../store/mindContext";
import { markdownToOutline, opmlToOutline } from "../mindmap/outline";
import { topicMeta, type MindDirection } from "../mindmap/types";
import type { MenuEntry } from "../store/contextMenu";
import {
  DEFAULT_CANVAS_COLOR,
  nextBackgroundColor,
  setCanvasBackground,
} from "../lib/canvasPalette";

async function doExportOutline(
  api: ExcalidrawImperativeAPI,
  kind: "markdown" | "opml",
): Promise<void> {
  const text = exportOutline(api, kind);
  if (!text) {
    useDocuments.setState({ error: "No mind map to export." });
    return;
  }
  const path = await platform.saveFileDialog(
    kind === "markdown" ? "mind-map.md" : "mind-map.opml",
  );
  if (path) await platform.saveTextAtomic(path, text);
}

async function doImportOutline(
  api: ExcalidrawImperativeAPI,
  kind: "markdown" | "opml",
): Promise<void> {
  const paths = await platform.openFileDialog({
    extensions: kind === "markdown" ? ["md", "markdown", "txt"] : ["opml", "xml"],
  });
  if (!paths?.length) return;
  try {
    const text = await platform.readText(paths[0]);
    const outline = kind === "markdown" ? markdownToOutline(text) : opmlToOutline(text);
    if (!outline) {
      useDocuments.setState({ error: "Could not parse the outline file." });
      return;
    }
    await importOutline(api, outline, currentTopicId(api) ? "branch" : "new");
  } catch (err) {
    useDocuments.setState({ error: `Import failed: ${String(err)}` });
  }
}

interface PaneProps {
  tabId: string;
  docId: string;
  visible: boolean;
  active: boolean;
}

/**
 * One Excalidraw instance per tab. Inactive panes stay MOUNTED (visibility
 * hidden, not display:none) so undo/redo history, zoom, pan and selection
 * survive tab switches (spec: preserve document state and history).
 */
export function EditorPane({ tabId, docId, visible, active }: PaneProps) {
  const viewId = useRef(`view_${tabId}`).current;
  const doc = useDocuments((s) => s.docs[docId]);
  const editable = useWorkspace((s) => editableTabForDoc(s.tabs, docId) === tabId);
  const applyChange = useDocuments((s) => s.applyChange);
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const [connectAnchor, setConnectAnchor] = useState<ConnectAnchor | null>(null);
  const [resync, setResync] = useState(0);
  const theme = useAppearance((s) => s.effective);
  const appearance = useAppearance();

  // Registration happens in the excalidrawAPI callback (the API arrives
  // asynchronously). Cleanup must be unconditional: without it every closed
  // tab leaks its registry entry — and the Excalidraw API it holds.
  useEffect(() => () => unregisterPane(viewId), [viewId]);

  // Keyboard-first mind map editing (DESIGN-SYSTEM §6.8): Tab = child,
  // Enter = sibling, Delete = branch — captured on document so they beat
  // Excalidraw's container-level handlers, but only while a topic is
  // selected and no text field is being edited.
  useEffect(() => {
    if (!active || !editable) return;
    const onKey = (ev: KeyboardEvent) => {
      const api = apiRef.current;
      if (!api) return;
      if (ev.key !== "Tab" && ev.key !== "Enter" && ev.key !== "Delete" && ev.key !== "Backspace") return;
      if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const target = ev.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT" || target?.isContentEditable) return;
      if (target?.closest?.(".context-menu, .toolbar, .inspector, .statusbar, .prompt-dialog")) return;
      const appState = api.getAppState() as { editingTextElement?: unknown };
      if (appState.editingTextElement) return;
      if (!currentTopicId(api)) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.key === "Tab") void addChild(api);
      else if (ev.key === "Enter") void addSibling(api);
      else void deleteBranch(api);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [active, editable]);

  // Synchronize this view when another view (or a reload) changed the doc.
  useEffect(() => {
    if (!doc || !apiRef.current) return;
    if (!doc.originViewId || doc.originViewId === viewId) return;
    apiRef.current.updateScene({
      elements: structuredClone(doc.elements),
      // Persisted appState fields must follow the document too (§6.7:
      // canvas background changes made in another view, grid settings).
      appState: {
        viewBackgroundColor: doc.appState.viewBackgroundColor ?? "#ffffff",
        gridSize: doc.appState.gridSize,
        gridStep: doc.appState.gridStep ?? 5,
        gridModeEnabled: doc.appState.gridModeEnabled ?? false,
      } as Pick<AppState, "viewBackgroundColor">,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    // updateScene cannot carry binary files — if the doc gained image files
    // this view doesn't have, remount so initialData delivers them.
    const have = apiRef.current.getFiles();
    const missing = Object.keys(doc.files).some((id) => !(id in have));
    if (missing) setResync((r) => r + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.dataVersion]);

  const openCanvasMenu = (e: {
    clientX: number;
    clientY: number;
    preventDefault(): void;
    stopPropagation(): void;
  }) => {
    // Capture-phase: suppress Excalidraw's own menu, show the app menu
    // (DESIGN-SYSTEM §6.5 — document actions, §6.8 — mind map controls).
    e.preventDefault();
    e.stopPropagation();
    const api = apiRef.current;
    if (api) {
      // right-clicking a topic makes it the active one for this menu
      const hit = topicAtPoint(api, e.clientX, e.clientY);
      if (hit) useMindContext.getState().setActive(hit);
    }
    const items: MenuEntry[] = [
      { id: "save", label: "Save", shortcut: "⌘S", onClick: () => void saveActive() },
      { id: "save-as", label: "Save As…", shortcut: "⇧⌘S", onClick: () => void saveAsActive() },
      { kind: "sep" },
      { id: "export-png", label: "Export PNG…", onClick: () => void exportActive("png") },
      { id: "export-svg", label: "Export SVG…", onClick: () => void exportActive("svg") },
      { kind: "sep" },
      {
        id: "toggle-inspector",
        label: "Toggle Inspector",
        shortcut: "⇧⌘I",
        onClick: () => useInspector.getState().toggle(),
      },
      { kind: "sep" },
      {
        id: "canvas-bg-next",
        label: `Canvas Background: ${doc.appState.viewBackgroundColor ?? DEFAULT_CANVAS_COLOR}`,
        disabled: !editable,
        onClick: () =>
          setCanvasBackground(tabId, docId, nextBackgroundColor(doc.appState.viewBackgroundColor)),
      },
      {
        id: "canvas-bg-reset",
        label: "Reset Canvas Background",
        disabled:
          !editable ||
          (doc.appState.viewBackgroundColor ?? DEFAULT_CANVAS_COLOR).toLowerCase() ===
          DEFAULT_CANVAS_COLOR,
        onClick: () => setCanvasBackground(tabId, docId, DEFAULT_CANVAS_COLOR),
      },
      { kind: "sep" },
      {
        id: "appearance",
        label: `Appearance: ${appearanceLabel(appearance.mode)}`,
        onClick: () => appearance.cycle(),
      },
    ];

    if (api && editable) {
      const elements = api.getSceneElements();
      const tid = currentTopicId(api);
      const topicEl = tid
        ? elements.find(
            (el) => el.type === "rectangle" && topicMeta(el)?.topicId === tid,
          )
        : undefined;
      const tMeta = topicEl ? topicMeta(topicEl) : null;

      items.push({ kind: "sep" });

      if (tid && tMeta) {
        const { trees } = buildAll(elements);
        const tree = trees.get(tMeta.mapId);
        const node = tree?.byId.get(tid);
        const mapMeta = getMapMeta(elements, tMeta.mapId);
        const dirs: MindDirection[] = ["right", "left", "bilateral", "top", "bottom"];
        const dirLabel: Record<MindDirection, string> = {
          right: "Right",
          left: "Left",
          bilateral: "Bilateral",
          top: "Top-Down",
          bottom: "Bottom-Up",
        };

        items.push(
          { id: "mm-child", label: "Add Child Topic", shortcut: "Tab", onClick: () => void addChild(api) },
          { id: "mm-sibling", label: "Add Sibling Topic", shortcut: "↩", onClick: () => void addSibling(api) },
          {
            id: "mm-collapse",
            label: tMeta.collapsed ? "Expand Branch" : "Collapse Branch",
            disabled: !tMeta.collapsed && (!node || node.children.length === 0),
            onClick: () => void toggleCollapse(api),
          },
          { id: "mm-delete", label: "Delete Branch", onClick: () => void deleteBranch(api) },
          { kind: "sep" },
          {
            id: "mm-direction",
            label: `Direction: ${dirLabel[mapMeta.direction]}`,
            onClick: () => {
              const i = dirs.indexOf(mapMeta.direction);
              void setDirection(api, dirs[(i + 1) % dirs.length]);
            },
          },
          {
            id: "mm-strategy",
            label: `Layout: ${mapMeta.strategy === "tree" ? "Tree" : "Layered (ELK)"}`,
            onClick: () =>
              void setStrategy(api, mapMeta.strategy === "tree" ? "elk" : "tree"),
          },
          {
            id: "mm-color-auto",
            label: "Branch Color: Automatic",
            onClick: () => void recolorBranch(api),
          },
          {
            id: "mm-color",
            label: "Branch Color…",
            onClick: () => {
              void askText("Branch color (#rrggbb)", tMeta.branchColor ?? "#4c6ef5").then(
                (v) => {
                  if (v && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim())) {
                    void recolorBranch(api, v.trim());
                  }
                },
              );
            },
          },
          {
            id: "mm-icon",
            label: "Topic Icon…",
            onClick: () => {
              void askText("Icon (emoji)", tMeta.icon ?? "").then((v) => {
                if (v !== null) void setTopicDecorations(api, { icon: v.trim() || null });
              });
            },
          },
          {
            id: "mm-note",
            label: "Topic Note…",
            onClick: () => {
              void askText("Note", tMeta.note ?? "").then((v) => {
                if (v !== null) void setTopicDecorations(api, { note: v.trim() || null });
              });
            },
          },
          {
            id: "mm-link",
            label: "Topic Link…",
            onClick: () => {
              const current = (topicEl as { link?: string | null } | undefined)?.link ?? "";
              void askText("Link (https://…)", current).then((v) => {
                if (v !== null) void setTopicDecorations(api, { link: v.trim() || null });
              });
            },
          },
          {
            id: "mm-attach",
            label: "Attachment…",
            onClick: () => {
              const a = tMeta.attachment;
              const initial = a ? `${a.name}${a.url ? ` ${a.url}` : ""}` : "";
              void askText("Attachment name or URL", initial).then((v) => {
                if (v === null) return;
                const value = v.trim();
                if (!value) {
                  void setTopicDecorations(api, { attachment: null });
                  return;
                }
                const parts = value.split(/\s+/);
                const url = parts.find((p) => /^https?:\/\//.test(p));
                void setTopicDecorations(api, {
                  attachment: { name: parts[0], url },
                });
              });
            },
          },
        );
      }

      const { trees } = buildAll(elements);
      if (trees.size > 0) {
        items.push(
          { id: "mm-export-md", label: "Export Outline (Markdown)…", onClick: () => void doExportOutline(api, "markdown") },
          { id: "mm-export-opml", label: "Export OPML…", onClick: () => void doExportOutline(api, "opml") },
        );
      }
      items.push(
        { id: "mm-new", label: "New Mind Map", onClick: () => void createMindMap(api) },
        { id: "mm-import-md", label: "Import Outline (Markdown)…", onClick: () => void doImportOutline(api, "markdown") },
        { id: "mm-import-opml", label: "Import OPML…", onClick: () => void doImportOutline(api, "opml") },
      );
    }

    useContextMenu.getState().open(e.clientX, e.clientY, items);
  };

  if (!doc) return null;

  return (
    <div
      ref={paneRef}
      className={`pane${visible ? " active" : ""}`}
      data-tab={tabId}
      data-readonly={!editable}
      onContextMenuCapture={(e) => openCanvasMenu(e)}
    >
      <Excalidraw
        viewModeEnabled={!editable}
        key={`${tabId}_${resync}`}
        excalidrawAPI={(api) => {
          apiRef.current = api;
          registerPane(viewId, api);
        }}
        initialData={{
          elements: doc.elements,
          appState: {
            viewBackgroundColor: doc.appState.viewBackgroundColor ?? "#ffffff",
            gridSize: doc.appState.gridSize,
          },
          files: doc.files,
        }}
        onChange={(elements, appState, files) => {
          const selected = elements.filter((element) => appState.selectedElementIds[element.id]);
          const element = selected.length === 1 ? selected[0] : null;
          const rect = paneRef.current?.getBoundingClientRect();
          const next = active && editable && element && isConnectable(element) && !topicMeta(element) && rect ? {
            id: element.id,
            x: (element.x + appState.scrollX) * appState.zoom.value + appState.offsetLeft - rect.left,
            y: (element.y + appState.scrollY) * appState.zoom.value + appState.offsetTop - rect.top,
            width: element.width * appState.zoom.value,
            height: element.height * appState.zoom.value,
          } : null;
          setConnectAnchor((prev) => JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
          if (editable) {
            applyChange(docId, {
              viewId,
              elements,
              appState: {
                viewBackgroundColor: appState.viewBackgroundColor,
                gridSize: appState.gridSize,
                gridStep: appState.gridStep,
                gridModeEnabled: appState.gridModeEnabled,
              },
              files,
            });
          }
          reportPaneSelection(tabId, appState);
          const api = apiRef.current;
          if (api && editable) {
            syncMindContext(api); // active topic follows real user selections
            scheduleMindmapTick(api);
          }
        }}
        theme={theme}
        UIOptions={{
          canvasActions: {
            saveToActiveFile: false,
            loadScene: false,
            toggleTheme: false,
            export: false,
          },
        }}
      >
        {/* Custom main menu: Excalidraw's built-in canvas-background picker
            offers only five near-identical off-whites; Loupe's palette
            (9 distinct colors) is the single source of truth (§6.6). */}
        <MainMenu>
          <MainMenu.DefaultItems.Export />
          <MainMenu.DefaultItems.SearchMenu />
          <MainMenu.DefaultItems.Help />
          <MainMenu.DefaultItems.ClearCanvas />
          <MainMenu.DefaultItems.Socials />
          <MainMenu.Item
            onSelect={() => useInspector.getState().setVisible(true)}
          >
            Canvas Background…
          </MainMenu.Item>
        </MainMenu>
      </Excalidraw>
      {active && editable && <QuickConnect anchor={connectAnchor} apiRef={apiRef} />}
      <MindMapControls docId={docId} active={active && editable} apiRef={apiRef} />
    </div>
  );
}
