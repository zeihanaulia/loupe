import { useEffect, useState, type DragEvent, type ReactNode } from "react";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { Toolbar } from "./components/Toolbar";
import { ZoomControls } from "./components/ZoomControls";
import { ShapesSidebar } from "./components/ShapesSidebar";
import { StatusBar } from "./components/StatusBar";
import { GroupView } from "./components/GroupView";
import { ErrorBanner } from "./components/ErrorBanner";
import { isTauri, platform } from "./lib/platform";
import { isSupportedDocumentPath } from "./lib/documentFormats";
import { offlineSymbols } from "./lib/offlineSymbols";
import { lucideSample, useOptionalPacks } from "./store/optionalPacks";
import { useDeviconCollection, useDeviconOperations } from "./store/deviconCollection";
import { useLucideCollection } from "./store/lucideCollection";
import { importSvgAsset, insertGeneralShape } from "./lib/actions";
import { generalShapes } from "./lib/generalShapes";
import {
  openPaths,
  runMenuAction,
  closeActiveTab,
  saveActive,
  saveAsActive,
  openFileDialog,
  splitActive,
  nextTab,
} from "./lib/actions";
import { useDocuments } from "./store/documents";
import { useWorkspace } from "./store/workspace";
import { useInspector } from "./store/inspector";
import { ContextMenuHost } from "./components/ContextMenu";
import { PromptDialog } from "./components/PromptDialog";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { askConfirm } from "./store/promptStore";
import { Inspector } from "./components/Inspector";
import { runNativeSmokeHook } from "./lib/smoke";
import { useAppearance } from "./store/appearance";
import { installGestureZoom } from "./lib/gestureZoom";
import type { WorkspaceRestore, WorkspaceSnapshot } from "./types";

/** Path → file version (mtime) the user declined to reload. */
const declinedMtimes = new Map<string, number>();
/** Single-flight guard for the external-modification checker. */
let externalCheckRunning = false;
/** True while a window-close flow is in progress — the external checker
 *  must stay silent so an unrelated dialog can't hijack the close. */
let closeRequested = false;

export default function App() {
  const [shapesVisible, setShapesVisible] = useState(true);
  useEffect(() => installGestureZoom(), []);
  const groups = useWorkspace((s) => s.groups);
  const orientation = useWorkspace((s) => s.orientation);
  const sizes = useWorkspace((s) => s.sizes);
  const error = useDocuments((s) => s.error);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  /* ---------- persist workspace (debounced) on any layout/doc change ---------- */
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        persistWorkspace();
        timer = null;
      }, 300);
    };
    const un1 = useWorkspace.subscribe(schedule);
    const un2 = useDocuments.subscribe(schedule);
    return () => {
      if (timer) clearTimeout(timer);
      un1();
      un2();
    };
  }, []);

  /* ---------- open files: OS events, menus, drag-drop ---------- */
  useEffect(() => {
    let unlistenFile: (() => void) | undefined;
    let unlistenMenu: (() => void) | undefined;
    let unlistenDrop: (() => void) | undefined;
    let cancelled = false;

    void (async () => {
      // Restore previous workspace FIRST so OS-opened files land after it.
      await restoreWorkspace();

      if (isTauri) {
        const { listen } = await import("@tauri-apps/api/event");
        const { invoke } = await import("@tauri-apps/api/core");
        if (cancelled) return;
        unlistenFile = await listen<string[]>("file-opened", (ev) => {
          void openPaths(ev.payload);
        });
        unlistenMenu = await listen<string>("menu-action", (ev) => {
          runMenuAction(ev.payload);
        });
        // Sync native View ▸ Appearance checkmarks with the stored mode.
        await invoke("set_appearance_mode", {
          mode: useAppearance.getState().mode,
        }).catch(() => {});
        // Listener attached: tell Rust it may emit, then drain cold-start files.
        await invoke("set_frontend_ready");
        const pending = await platform.pendingFiles();
        if (pending.length) void openPaths(pending);
        void runNativeSmokeHook();

        try {
          unlistenDrop = await listen<{ paths: string[] }>(
            "tauri://drag-drop",
            (ev) => {
              const paths = ev.payload?.paths?.filter(isSupportedDocumentPath);
              if (paths?.length) void openPaths(paths);
            },
          );
        } catch {
          /* event name differs — HTML5 drop below still works */
        }
      }
    })();

    return () => {
      cancelled = true;
      unlistenFile?.();
      unlistenMenu?.();
      unlistenDrop?.();
    };
  }, []);

  /* ---------- window close guard: unsaved changes ---------- */
  useEffect(() => {
    if (isTauri) {
      void (async () => {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const win = getCurrentWindow();
        const runCloseFlow = async () => {
          try {
            const saveFirst = await askConfirm(
              "You have unsaved changes. Save them before quitting?",
              "Save All",
              "Cancel",
            );
            if (!saveFirst) {
              const discard = await askConfirm(
                "Quit without saving your changes?",
                "Quit",
                "Cancel",
              );
              if (discard) await win.destroy();
              else closeRequested = false; // Cancel → stay open
              return;
            }
            const dirtyIds = Object.values(useDocuments.getState().docs)
              .filter((d) => d.dirty)
              .map((d) => d.id);
            for (const id of dirtyIds) {
              const ok = await useDocuments.getState().save(id);
              if (!ok) return;
            }
            const latest = useDocuments.getState();
            for (const id of Object.keys(latest.docs)) latest.flush(id);
            if (useDocuments.getState().anyDirty()) return;
            await win.destroy();
          } catch (err) {
            console.error("[close] failed; keeping window open:", err);
          } finally {
            closeRequested = false;
          }
        };

        const un = await win.onCloseRequested((event) => {
          const docs = useDocuments.getState();
          for (const id of Object.keys(docs.docs)) docs.flush(id);
          if (useDocuments.getState().anyDirty() === false) return; // clean → close
          event.preventDefault(); // cancel synchronously, then return!
          if (closeRequested) return; // flow already running
          closeRequested = true;
          void runCloseFlow();
        });
        return un;
      })();
    } else {
      const handler = (e: BeforeUnloadEvent) => {
        if (useDocuments.getState().anyDirty()) {
          e.preventDefault();
          e.returnValue = "";
        }
      };
      window.addEventListener("beforeunload", handler);
      return () => window.removeEventListener("beforeunload", handler);
    }
  }, []);

  /* ---------- external modification check on focus (native only) ---------- */
  useEffect(() => {
    if (!isTauri) return;
    const onFocus = () => {
      if (externalCheckRunning || closeRequested) return;
      externalCheckRunning = true;
      void (async () => {
        try {
          const docs = Object.values(useDocuments.getState().docs);
          for (const d of docs) {
            if (d.externalModified) continue; // already surfaced once
            const info = await platform.fileInfo(d.path);
            if (!info || info.mtimeMs === d.mtime) continue;
            if (declinedMtimes.get(d.path) === info.mtimeMs) continue;
            const changed = await useDocuments.getState().checkExternal(d.id);
            if (!changed) continue;
            const fresh = useDocuments.getState().docs[d.id];
            if (!fresh || fresh.dirty) continue; // save flow warns instead
            const reload = await askConfirm(
              `"${fresh.name}" was changed on disk. Reload it from disk?`,
              "Reload",
              "Keep Viewing",
            );
            if (reload) {
              declinedMtimes.delete(d.path);
              await useDocuments.getState().reloadFromDisk(d.id);
            } else {
              declinedMtimes.set(d.path, info.mtimeMs); // mute this version
            }
          }
        } catch (err) {
          console.warn("[external-check] failed:", err);
        } finally {
          externalCheckRunning = false;
        }
      })();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  /* ---------- browser-only keyboard shortcuts (menus handle native) ---------- */
  useEffect(() => {
    if (isTauri) return;
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === "o") {
        e.preventDefault();
        void openFileDialog();
      } else if (key === "s") {
        e.preventDefault();
        if (e.shiftKey) void saveAsActive();
        else void saveActive();
      } else if (key === "w") {
        e.preventDefault();
        void closeActiveTab();
      } else if (key === "\\") {
        e.preventDefault();
        splitActive(e.shiftKey ? "vertical" : "horizontal");
      } else if (e.altKey && key === "arrowright") {
        e.preventDefault();
        nextTab(1);
      } else if (e.altKey && key === "arrowleft") {
        e.preventDefault();
        nextTab(-1);
      } else if (key === "i" && e.shiftKey) {
        e.preventDefault();
        useInspector.getState().toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ---------- HTML5 file drop (browser mode / fallback) ---------- */
  const onDrop = (e: DragEvent) => {
    const files = Array.from(e.dataTransfer.files ?? []).filter((f) => isSupportedDocumentPath(f.name));
    if (!files.length) return;
    e.preventDefault();
    void (async () => {
      for (const f of files) {
        const text = await f.text();
        useDocuments.getState().openText(text, f.name);
      }
    })();
  };

  /* ---------- drag & drop: move tabs between groups ---------- */
  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const tabId = String(active.id);
    const overId = String(over.id);
    if (overId === tabId) return;
    const ws = useWorkspace.getState();
    if (overId.startsWith("bar:")) {
      const gid = overId.slice(4);
      const g = ws.groups.find((x) => x.id === gid);
      if (!g) return;
      ws.moveTab(tabId, gid, g.tabIds.length);
    } else {
      const g = ws.groups.find((x) => x.tabIds.includes(overId));
      if (!g) return;
      ws.moveTab(tabId, g.id, g.tabIds.indexOf(overId));
    }
  };

  const children: ReactNode[] = [];
  groups.forEach((g, i) => {
    if (i > 0) {
      children.push(
        <PanelResizeHandle key={`h_${g.id}`} className="resize-handle" />,
      );
    }
    children.push(
      <Panel
        key={g.id}
        className="panel-fill"
        defaultSize={sizes[i]}
        minSize={15}
      >
        <GroupView group={g} />
      </Panel>,
    );
  });

  return (
    <div className="app" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}
      onDragOverCapture={(e) => {
        if (e.dataTransfer.types.includes("application/x-loupe-shape")) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDropCapture={(e) => {
        if (!e.dataTransfer.types.includes("application/x-loupe-shape")) return;
        e.preventDefault();
        e.stopPropagation();
        const id = e.dataTransfer.getData("application/x-loupe-shape");
        const general = generalShapes.find((item) => item.id === id);
        const builtIn = offlineSymbols.find((item) => item.id === id);
        const packSvg = id === lucideSample.symbolId ? useOptionalPacks.getState().svg : null;
        const symbol = builtIn ?? (packSvg ? { svg: packSvg } : undefined) ??
          useLucideCollection.getState().symbols.find((item) => item.id === id) ??
          useDeviconCollection.getState().symbols.find((item) => item.id === id) ??
          useDeviconOperations.getState().symbols.find((item) => item.id === id);
        const pane = (e.target as HTMLElement).closest<HTMLElement>(".pane.active");
        if (!pane?.dataset.tab || pane.dataset.readonly !== "false") return;
        const drop = { tabId: pane.dataset.tab, clientX: e.clientX, clientY: e.clientY };
        if (general) insertGeneralShape(general.type, drop);
        else if (symbol) void importSvgAsset(symbol.svg, drop);
      }}>
      <Toolbar shapesVisible={shapesVisible} onToggleShapes={() => setShapesVisible((visible) => !visible)} />
      {error && <ErrorBanner message={error} />}
      <div className="workspace">
        {shapesVisible && <ShapesSidebar onClose={() => setShapesVisible(false)} />}
        <div className="workspace-main">
          <DndContext sensors={sensors} onDragEnd={onDragEnd}>
            {groups.length === 1 ? (
              <GroupView group={groups[0]} />
            ) : (
              <PanelGroup
                direction={orientation}
                className="panel-group-fill"
                onLayout={(next) => useWorkspace.getState().setSizes(next)}
              >
                {children}
              </PanelGroup>
            )}
          </DndContext>
          <ZoomControls />
        </div>
        <Inspector />
      </div>
      <ContextMenuHost />
      <PromptDialog />
      <ConfirmDialog />
      <StatusBar />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Workspace persistence (path-based; doc ids don't survive restart)   */
/* ------------------------------------------------------------------ */

interface PersistedTab {
  path: string;
}
interface PersistedSnapshot {
  tabs: Record<string, PersistedTab>;
  groups: WorkspaceSnapshot["groups"];
  activeGroupId: string;
  orientation: WorkspaceSnapshot["orientation"];
  sizes: number[];
}

async function restoreWorkspace(): Promise<void> {
  try {
    const raw = await platform.workspaceSnapshot();
    if (!raw) return;
    const snap = JSON.parse(raw) as PersistedSnapshot;
    if (!snap.groups?.length) return;

    // Open every referenced path silently (no tab creation yet). Tabs whose
    // paths canonicalize to the SAME file (symlink aliases like /tmp vs
    // /private/tmp, or a snapshot polluted before path canonicalization)
    // collapse into one document instead of resurrecting the duplicate-doc
    // "changed on disk" dialog loop.
    const pathToDoc = new Map<string, string>();
    const seenCanonical = new Set<string>();
    for (const t of Object.values(snap.tabs)) {
      if (pathToDoc.has(t.path)) continue;
      const canonical = await platform.canonicalize(t.path);
      if (seenCanonical.has(canonical)) continue;
      seenCanonical.add(canonical);
      const res = await useDocuments.getState().openPath(canonical, {
        silent: true,
      });
      if (res.docId) pathToDoc.set(t.path, res.docId);
    }

    // Remap old tab ids → new tabs backed by the reopened docs.
    const newTabs: WorkspaceSnapshot["tabs"] = {};
    const remap = new Map<string, string>();
    for (const [oldTabId, t] of Object.entries(snap.tabs)) {
      const docId = pathToDoc.get(t.path);
      if (!docId) continue;
      const newTabId = `${oldTabId}_r`;
      newTabs[newTabId] = { id: newTabId, docId };
      remap.set(oldTabId, newTabId);
    }
    const groups = snap.groups
      .map((g) => ({
        ...g,
        tabIds: g.tabIds.map((id) => remap.get(id)).filter(Boolean) as string[],
        activeTabId: g.activeTabId ? remap.get(g.activeTabId) ?? null : null,
      }))
      .filter((g) => g.tabIds.length > 0);
    if (groups.length === 0) return;

    const restore: WorkspaceRestore = {
      tabs: newTabs,
      groups,
      activeGroupId: groups.some((g) => g.id === snap.activeGroupId)
        ? snap.activeGroupId
        : groups[0].id,
      orientation: snap.orientation ?? "horizontal",
      sizes: snap.sizes?.length === groups.length ? snap.sizes : [],
    };
    useWorkspace.getState().hydrate(restore);
  } catch {
    /* corrupt snapshot — start fresh */
  }
}

function persistWorkspace(): void {
  const ws = useWorkspace.getState();
  const docs = useDocuments.getState().docs;
  const tabs: Record<string, PersistedTab> = {};
  for (const [id, tab] of Object.entries(ws.tabs)) {
    const doc = docs[tab.docId];
    if (doc?.path) tabs[id] = { path: doc.path };
  }
  const groups = ws.groups
    .map((g) => ({
      ...g,
      tabIds: g.tabIds.filter((id) => tabs[id]),
      activeTabId: g.activeTabId && tabs[g.activeTabId] ? g.activeTabId : null,
    }))
    .filter((g) => g.tabIds.length > 0);
  if (groups.length === 0) return;
  const snap: PersistedSnapshot = {
    tabs,
    groups,
    activeGroupId: ws.activeGroupId,
    orientation: ws.orientation,
    sizes: ws.sizes,
  };
  void platform.saveWorkspaceSnapshot(JSON.stringify(snap));
}
