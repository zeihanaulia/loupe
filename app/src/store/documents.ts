import { create } from "zustand";
import {
  canonicalJson,
  fileNameOf,
  loadScene,
  SceneParseError,
  serializeScene,
} from "../lib/excalidrawIO";
import { platform } from "../lib/platform";
import { askConfirm } from "./promptStore";
import type { AppState, BinaryFiles, ExcalidrawElement, OpenResult } from "../types";
import { useWorkspace } from "./workspace";

export interface ApplyChangeInput {
  viewId: string;
  elements: readonly ExcalidrawElement[];
  appState: Partial<AppState>;
  files: BinaryFiles;
}

export interface OpenPathOptions {
  /** Open the doc without creating/focusing a tab (used by workspace restore). */
  silent?: boolean;
}

interface DocumentsStore {
  docs: Record<string, Doc>;
  order: string[];
  error: string | null;

  /** Open a file path: reuse existing doc/tab if already open. */
  openPath(path: string, opts?: OpenPathOptions): Promise<OpenResult>;
  /** Open from in-memory JSON (e.g. clipboard paste). */
  openJson(contents: string, name: string, path?: string): OpenResult;
  applyChange(docId: string, input: ApplyChangeInput): void;
  flush(docId: string): void;
  save(docId: string): Promise<boolean>;
  saveAs(docId: string, path: string): Promise<boolean>;
  /** Save the "active" doc of the workspace (menu shortcut entry point). */
  saveActive(): Promise<boolean>;
  closeDoc(docId: string): Promise<void>;
  reloadFromDisk(docId: string): Promise<void>;
  /** mtime check — returns true when disk changed since last open/save. */
  checkExternal(docId: string): Promise<boolean>;
  acknowledgeExternal(docId: string): void;
  clearError(): void;
  anyDirty(): boolean;
}

const FLUSH_DELAY_MS = 200;

type Doc = import("../types").Doc;

let seq = 0;
const uid = () => `doc_${Date.now().toString(36)}_${seq++}`;

/** In-flight opens per CANALICAL path — concurrent opens share one load. */
const inFlightOpens = new Map<string, Promise<OpenResult>>();

/** Pending (pre-debounce) scene state per doc. */
const pending = new Map<
  string,
  {
    elements: readonly ExcalidrawElement[];
    appState: Partial<AppState>;
    files: BinaryFiles;
    originViewId: string;
    timer: ReturnType<typeof setTimeout>;
  }
>();

function activeDocId(): string | null {
  const ws = useWorkspace.getState();
  const g = ws.groups.find((x) => x.id === ws.activeGroupId) ?? ws.groups[0];
  if (!g?.activeTabId) return null;
  return ws.tabs[g.activeTabId]?.docId ?? null;
}

export const useDocuments = create<DocumentsStore>((set, get) => {
  function commitPending(docId: string): boolean {
    const p = pending.get(docId);
    if (!p) return false;
    pending.delete(docId);
    clearTimeout(p.timer);
    const doc = get().docs[docId];
    if (!doc) return false;
    const json = serializeScene(p.elements, p.appState, p.files);
    // Canonical compare: serializer key-order differs between restore()
    // and onChange() paths, so raw string equality flagged clean documents
    // as dirty (and would starve nothing less than the close flow).
    if (canonicalJson(json) === canonicalJson(doc.json)) {
      // View-state-only change (zoom/pan) — nothing to persist or sync.
      // MUST stay write-free: any store write re-renders the pane, which can
      // re-trigger onChange and starve the debounced workspace persist.
      return false;
    }
    set({
      docs: {
        ...get().docs,
        [docId]: {
          ...doc,
          elements: p.elements,
          appState: p.appState,
          files: p.files,
          json,
          dirty: canonicalJson(json) !== canonicalJson(doc.savedJson),
          dataVersion: doc.dataVersion + 1,
          originViewId: p.originViewId,
        },
      },
    });
    syncDraft(docId);
    return true;
  }

  /** Load (or reuse) a document for an already-canonical path. */
  const openCanonical = async (path: string): Promise<OpenResult> => {
    const existing = Object.values(get().docs).find((d) => d.path === path);
    if (existing) return { docId: existing.id, alreadyOpen: true };
    try {
      const contents = await platform.readText(path);
      const scene = loadScene(contents);
      const info = await platform.fileInfo(path);

      // Crash-recovery: prefer a newer draft over the on-disk file.
      let loaded = scene;
      let dirty = false;
      const draft = await platform.draftLoad(path);
      if (draft) {
        try {
          const draftScene = loadScene(draft);
          if (canonicalJson(draftScene.json) !== canonicalJson(scene.json)) {
            loaded = draftScene;
            dirty = true;
          } else {
            await platform.draftDelete(path);
          }
        } catch {
          await platform.draftDelete(path);
        }
      }

      const doc: Doc = {
        id: uid(),
        path,
        name: fileNameOf(path),
        elements: loaded.elements,
        appState: loaded.appState,
        files: loaded.files,
        json: loaded.json,
        savedJson: scene.json,
        dirty,
        dataVersion: 0,
        originViewId: null,
        mtime: info?.mtimeMs ?? null,
        externalModified: false,
      };
      set({ docs: { ...get().docs, [doc.id]: doc }, order: [...get().order, doc.id] });
      return { docId: doc.id, alreadyOpen: false };
    } catch (err) {
      const msg =
        err instanceof SceneParseError
          ? `${fileNameOf(path)}: ${err.message}`
          : `Could not open ${fileNameOf(path)}: ${String(err)}`;
      set({ error: msg });
      return { docId: "", alreadyOpen: false, error: msg };
    }
  };

  function scheduleCommit(docId: string, input: ApplyChangeInput) {
    const existing = pending.get(docId);
    if (existing) clearTimeout(existing.timer);
    const timer = setTimeout(() => commitPending(docId), FLUSH_DELAY_MS);
    pending.set(docId, {
      elements: input.elements,
      appState: input.appState,
      files: input.files,
      originViewId: input.viewId,
      timer,
    });
  }

  return {
    docs: {},
    order: [],
    error: null,

    async openPath(path, opts) {
      // Canonicalize FIRST: on macOS /tmp/x and /private/tmp/x are the same
      // file — string-path dedupe without this created TWO documents for one
      // file, which then fought each other over mtime ("changed on disk"
      // dialog loop).
      const canonical = await platform.canonicalize(path);

      // Concurrent opens of the same file share a single load (race guard:
      // restore + OS file-open + dialog could otherwise both pass the
      // "existing" check before either inserted the doc).
      let op = inFlightOpens.get(canonical);
      if (!op) {
        op = openCanonical(canonical);
        inFlightOpens.set(canonical, op);
        void op.finally(() => inFlightOpens.delete(canonical));
      }
      const res = await op;

      // Tab + recents are per-CALLER (silent restore callers skip).
      if (!opts?.silent && res.docId) {
        useWorkspace.getState().ensureTab(res.docId); // idempotent by docId
        await platform.addRecentFile(canonical);
      }
      return res;
    },

    openJson(contents, name, path = "") {
      try {
        const scene = loadScene(contents);
        const doc: Doc = {
          id: uid(),
          path,
          name,
          elements: scene.elements,
          appState: scene.appState,
          files: scene.files,
          json: scene.json,
          savedJson: scene.json,
          dirty: false,
          dataVersion: 0,
          originViewId: null,
          mtime: null,
          externalModified: false,
        };
        set({ docs: { ...get().docs, [doc.id]: doc }, order: [...get().order, doc.id] });
        useWorkspace.getState().ensureTab(doc.id);
        return { docId: doc.id, alreadyOpen: false };
      } catch (err) {
        const msg = `Could not read clipboard drawing: ${String(err)}`;
        set({ error: msg });
        return { docId: "", alreadyOpen: false, error: msg };
      }
    },

    applyChange(docId, input) {
      if (!get().docs[docId]) return;
      scheduleCommit(docId, input);
    },

    flush(docId) {
      commitPending(docId);
    },

    async save(docId) {
      const doc = get().docs[docId];
      if (!doc || !doc.path) return false;
      get().flush(docId);
      const fresh = get().docs[docId];
      if (!fresh) return false;

      // Never silently overwrite external modifications.
      if (await get().checkExternal(docId)) {
        const ok = await askConfirm(
          `"${fresh.name}" was modified on disk since you opened it.\n\nOverwrite the file on disk with your version?`,
          "Overwrite",
          "Cancel",
        );
        if (!ok) return false;
      }
      try {
        await platform.saveTextAtomic(fresh.path, fresh.json);
        const info = await platform.fileInfo(fresh.path);
        set({
          docs: {
            ...get().docs,
            [docId]: {
              ...fresh,
              savedJson: fresh.json,
              dirty: false,
              mtime: info?.mtimeMs ?? Date.now(),
              externalModified: false,
            },
          },
        });
        await platform.draftDelete(fresh.path);
        await platform.addRecentFile(fresh.path);
        return true;
      } catch (err) {
        set({ error: `Save failed: ${String(err)}` });
        return false;
      }
    },

    async saveAs(docId, path) {
      const doc = get().docs[docId];
      if (!doc || !path) return false;
      get().flush(docId);
      const fresh = get().docs[docId];
      if (!fresh) return false;
      try {
        await platform.saveTextAtomic(path, fresh.json);
        const info = await platform.fileInfo(path);
        set({
          docs: {
            ...get().docs,
            [docId]: {
              ...fresh,
              path,
              name: fileNameOf(path),
              savedJson: fresh.json,
              dirty: false,
              mtime: info?.mtimeMs ?? Date.now(),
              externalModified: false,
            },
          },
        });
        await platform.draftDelete(doc.path);
        await platform.addRecentFile(path);
        return true;
      } catch (err) {
        set({ error: `Save As failed: ${String(err)}` });
        return false;
      }
    },

    async saveActive() {
      const id = activeDocId();
      if (!id) return false;
      return get().save(id);
    },

    async closeDoc(docId) {
      const doc = get().docs[docId];
      if (!doc) return;
      get().flush(docId);
      const fresh = get().docs[docId];
      if (fresh?.dirty) {
        const saveFirst = await askConfirm(
          `Save changes to "${fresh.name}" before closing?`,
          "Save",
          "Don't Save",
        );
        if (saveFirst) {
          const saved = await get().save(docId);
          if (!saved) return; // user cancelled the save/overwrite dialog
        } else {
          // "Don't Save" — drop the draft so it doesn't resurrect later.
          await platform.draftDelete(fresh.path);
        }
      }
      const { [docId]: _closed, ...rest } = get().docs;
      set({ docs: rest, order: get().order.filter((id) => id !== docId) });
    },

    async reloadFromDisk(docId) {
      const doc = get().docs[docId];
      if (!doc) return;
      get().flush(docId);
      pending.delete(docId);
      try {
        const contents = await platform.readText(doc.path);
        const scene = loadScene(contents);
        const info = await platform.fileInfo(doc.path);
        await platform.draftDelete(doc.path);
        set({
          docs: {
            ...get().docs,
            [docId]: {
              ...doc,
              elements: scene.elements,
              appState: scene.appState,
              files: scene.files,
              json: scene.json,
              savedJson: scene.json,
              dirty: false,
              dataVersion: doc.dataVersion + 1,
              originViewId: "__reload__",
              mtime: info?.mtimeMs ?? null,
              externalModified: false,
                },
          },
        });
      } catch (err) {
        set({ error: `Reload failed: ${String(err)}` });
      }
    },

    async checkExternal(docId) {
      const doc = get().docs[docId];
      if (!doc || !doc.path || doc.mtime === null) return false;
      const info = await platform.fileInfo(doc.path);
      if (!info) return false;
      const changed = info.mtimeMs !== doc.mtime;
      if (changed && !doc.externalModified) {
        set({
          docs: { ...get().docs, [docId]: { ...doc, externalModified: true } },
        });
      }
      return changed;
    },

    acknowledgeExternal(docId) {
      const doc = get().docs[docId];
      if (!doc) return;
      set({
        docs: { ...get().docs, [docId]: { ...doc, externalModified: false } },
      });
    },

    clearError() {
      set({ error: null });
    },

    anyDirty() {
      return Object.values(get().docs).some((d) => d.dirty);
    },
  };
});

/* ---------------- crash-recovery drafts (debounced) ---------------- */

const draftTimers = new Map<string, ReturnType<typeof setTimeout>>();

/** Called after every committed change: keep a draft on disk while dirty. */
function syncDraft(docId: string) {
  const doc = get_docs()[docId];
  if (!doc) return;
  const prev = draftTimers.get(docId);
  if (prev) clearTimeout(prev);
  if (!doc.dirty) {
    void platform.draftDelete(doc.path);
    draftTimers.delete(docId);
    return;
  }
  const timer = setTimeout(() => {
    const d = get_docs()[docId];
    if (d?.dirty) void platform.draftSave(d.path, d.json);
    draftTimers.delete(docId);
  }, 500);
  draftTimers.set(docId, timer);
}

function get_docs(): Record<string, Doc> {
  return useDocuments.getState().docs;
}
