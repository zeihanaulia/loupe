import { useEffect, useRef, useState } from "react";
import { CaptureUpdateAction, Excalidraw, MainMenu } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI, AppState } from "@excalidraw/excalidraw/types";
import { useDocuments } from "../store/documents";
import { reportPaneSelection, useInspector } from "../store/inspector";
import { useContextMenu } from "../store/contextMenu";
import { useAppearance, appearanceLabel } from "../store/appearance";
import { registerPane, unregisterPane } from "../lib/paneRegistry";
import { saveActive, saveAsActive, exportActive } from "../lib/actions";
import {
  DEFAULT_CANVAS_COLOR,
  nextBackgroundColor,
  setCanvasBackground,
} from "../lib/canvasPalette";

interface PaneProps {
  tabId: string;
  docId: string;
  active: boolean;
}

/**
 * One Excalidraw instance per tab. Inactive panes stay MOUNTED (visibility
 * hidden, not display:none) so undo/redo history, zoom, pan and selection
 * survive tab switches (spec: preserve document state and history).
 */
export function EditorPane({ tabId, docId, active }: PaneProps) {
  const viewId = useRef(`view_${tabId}`).current;
  const doc = useDocuments((s) => s.docs[docId]);
  const applyChange = useDocuments((s) => s.applyChange);
  const apiRef = useRef<ExcalidrawImperativeAPI | null>(null);
  const [resync, setResync] = useState(0);
  const theme = useAppearance((s) => s.effective);
  const appearance = useAppearance();

  // Register this pane so the Inspector can drive it (updateScene).
  useEffect(() => {
    if (!apiRef.current) return;
    registerPane(viewId, apiRef.current);
    return () => unregisterPane(viewId);
  }, [viewId]);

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

  if (!doc) return null;

  return (
    <div
      className={`pane${active ? " active" : ""}`}
      data-tab={tabId}
      onContextMenuCapture={(e) => {
        // Capture-phase: suppress Excalidraw's own menu, show the app menu
        // (DESIGN-SYSTEM §6.5 — document actions on canvas).
        e.preventDefault();
        e.stopPropagation();
        useContextMenu.getState().open(e.clientX, e.clientY, [
          { id: "save", label: "Save", shortcut: "⌘S", onClick: () => void saveActive() },
          {
            id: "save-as",
            label: "Save As…",
            shortcut: "⇧⌘S",
            onClick: () => void saveAsActive(),
          },
          { kind: "sep" },
          {
            id: "export-png",
            label: "Export PNG…",
            onClick: () => void exportActive("png"),
          },
          {
            id: "export-svg",
            label: "Export SVG…",
            onClick: () => void exportActive("svg"),
          },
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
            label: `Canvas Background: ${
              doc.appState.viewBackgroundColor ?? DEFAULT_CANVAS_COLOR
            }`,
            onClick: () =>
              setCanvasBackground(
                tabId,
                docId,
                nextBackgroundColor(doc.appState.viewBackgroundColor),
              ),
          },
          {
            id: "canvas-bg-reset",
            label: "Reset Canvas Background",
            disabled:
              (doc.appState.viewBackgroundColor ?? DEFAULT_CANVAS_COLOR).toLowerCase() ===
              DEFAULT_CANVAS_COLOR,
            onClick: () =>
              setCanvasBackground(tabId, docId, DEFAULT_CANVAS_COLOR),
          },
          { kind: "sep" },
          {
            id: "appearance",
            label: `Appearance: ${appearanceLabel(appearance.mode)}`,
            onClick: () => appearance.cycle(),
          },
        ]);
      }}
    >
      <Excalidraw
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
          applyChange(docId, {
            viewId,
            elements,
            // Forward exactly the fields Excalidraw's serializeAsJSON
            // persists (viewBackgroundColor, gridSize, gridStep,
            // gridModeEnabled) so a freshly opened doc never flips dirty.
            appState: {
              viewBackgroundColor: appState.viewBackgroundColor,
              gridSize: appState.gridSize,
              gridStep: appState.gridStep,
              gridModeEnabled: appState.gridModeEnabled,
            },
            files,
          });
          reportPaneSelection(tabId, appState);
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
    </div>
  );
}
