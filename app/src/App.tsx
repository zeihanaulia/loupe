import { useEffect, type DragEvent, type ReactNode } from "react";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { Toolbar } from "./components/Toolbar";
import { StatusBar } from "./components/StatusBar";
import { GroupView } from "./components/GroupView";
import { ErrorBanner } from "./components/ErrorBanner";
import { isTauri, platform } from "./lib/platform";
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
import { Inspector } from "./components/Inspector";
import { runNativeSmokeHook } from "./lib/smoke";
import { useAppearance } from "./store/appearance";
import type { WorkspaceRestore, WorkspaceSnapshot } from "./types";

export default function App() {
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
              const paths = ev.payload?.paths?.filter((p: string) =>
                p.toLowerCase().endsWith(".excalidraw"),
              );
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
        const un = await win.onCloseRequested(async (event) => {
          const docs = useDocuments.getState();
          if (!docs.anyDirty()) return;
          event.preventDefault();
          const saveFirst = await platform.confirm(
            "You have unsaved changes. Save them before quitting?",
            "Save All",
            "Cancel",
          );
          if (!saveFirst) {
            const discard = await platform.confirm(
              "Quit without saving your changes?",
              "Quit",
              "Cancel",
            );
            if (discard) await win.destroy();
            return;
          }
          for (const id of Object.values(docs.docs)
            .filter((d) => d.dirty)
            .map((d) => d.id)) {
            const ok = await useDocuments.getState().save(id);
            if (!ok) return; // cancelled — keep the app open
          }
          await win.destroy();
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
      void (async () => {
        const state = useDocuments.getState();
        for (const d of Object.values(state.docs)) {
          if (d.externalModified) continue; // already surfaced once
          const changed = await state.checkExternal(d.id);
          if (!changed) continue;
          const fresh = useDocuments.getState().docs[d.id];
          if (!fresh || fresh.dirty) continue; // save flow warns instead
          const reload = await platform.confirm(
            `"${fresh.name}" was changed on disk. Reload it from disk?`,
            "Reload",
            "Keep Viewing",
          );
          if (reload) await useDocuments.getState().reloadFromDisk(d.id);
          // decline → keep externalModified flag; status bar shows the warning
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
    const files = Array.from(e.dataTransfer.files ?? []);
    const excalidraw = files.filter((f) => f.name.toLowerCase().endsWith(".excalidraw"));
    if (!excalidraw.length) return;
    e.preventDefault();
    void (async () => {
      for (const f of excalidraw) {
        const text = await f.text();
        useDocuments.getState().openJson(text, f.name);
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
    <div className="app" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <Toolbar />
      {error && <ErrorBanner message={error} />}
      <div className="workspace">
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
        </div>
        <Inspector />
      </div>
      <ContextMenuHost />
      <PromptDialog />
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

    // Open every referenced path silently (no tab creation yet).
    const pathToDoc = new Map<string, string>();
    const uniquePaths = [
      ...new Set(Object.values(snap.tabs).map((t) => t.path)),
    ];
    for (const path of uniquePaths) {
      const res = await useDocuments.getState().openPath(path, {
        silent: true,
      });
      if (res.docId) pathToDoc.set(path, res.docId);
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
