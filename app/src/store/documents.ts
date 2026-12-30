import { create } from "zustand";
import {
  canonicalJson,
  fileNameOf,
  SceneParseError,
} from "../lib/excalidrawIO";
import { getDocumentFormat, getDocumentFormatForPath } from "../lib/documentFormats";
import { platform } from "../lib/platform";
import { askConfirm } from "./promptStore";
import type { AppState, BinaryFiles, ExcalidrawElement, OpenResult } from "../types";
import { editableTabForDoc, useWorkspace } from "./workspace";

export interface ApplyChangeInput {
  viewId: string;
  elements: readonly ExcalidrawElement[];
  appState: Partial<AppState>;
  files: BinaryFiles;
  /** Native text payload for source formats (Mermaid); ignored by scenes. */
  json?: string;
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
  openText(contents: string, name: string): OpenResult;
  applyChange(docId: string, input: ApplyChangeInput): boolean;
  /** Native text edit (Mermaid source editor); same debounced commit path. */
  applyText(docId: string, text: string, viewId: string): boolean;
  flush(docId: string): void;
  save(docId: string): Promise<boolean>;
  saveAs(docId: string, path: string): Promise<boolean>;
  rename(docId: string, name: string): Promise<boolean>;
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
const sceneFormat = getDocumentFormat("excalidraw");

type Doc = import("../types").Doc;

let seq = 0;
const uid = () => `doc_${Date.now().toString(36)}_${seq++}`;

/** In-flight opens per CANALICAL path — concurrent opens share one load. */
const inFlightOpens = new Map<string, Promise<OpenResult>>();

/** Order all writes for a document, including Save As, by request. */
const saveQueues = new Map<string, Promise<boolean>>();
const draftQueues = new Map<string, Promise<void>>();
function serializeDraft(docId: string, run: () => Promise<void>): Promise<void> {
  const previous = draftQueues.get(docId);
  const current = previous ? previous.catch(() => {}).then(run) : run();
  draftQueues.set(docId, current);
  void current.then(
    () => { if (draftQueues.get(docId) === current) draftQueues.delete(docId); },
    () => { if (draftQueues.get(docId) === current) draftQueues.delete(docId); },
  );
  return current;
}
function serializeSave(docId: string, run: () => Promise<boolean>): Promise<boolean> {
  const previous = saveQueues.get(docId);
  const current = previous ? previous.catch(() => false).then(run) : run();
  saveQueues.set(docId, current);
  void current.then(
    () => { if (saveQueues.get(docId) === current) saveQueues.delete(docId); },
    () => { if (saveQueues.get(docId) === current) saveQueues.delete(docId); },
  );
  return current;
}

/** Pending (pre-debounce) content state per doc. */
const pending = new Map<
  string,
  {
    elements: readonly ExcalidrawElement[];
    appState: Partial<AppState>;
    files: BinaryFiles;
    json?: string;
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
    const json = getDocumentFormat(doc.formatId).serialize(p);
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
      const format = getDocumentFormatForPath(path);
      const contents = await platform.readText(path);
      const scene = format.load(contents);
      const info = await platform.fileInfo(path);

      // Crash-recovery: prefer a newer draft over the on-disk file.
      let loaded = scene;
      let dirty = false;
      const draft = await platform.draftLoad(path);
      if (draft) {
        try {
          const draftScene = format.load(draft);
          if (canonicalJson(draftScene.json) !== canonicalJson(scene.json)) {
            loaded = draftScene;
            dirty = true;
          } else {
            await platform.draftDelete(path);
          }
        } catch {
          // A damaged draft (e.g. truncated by a crash mid-write) must never
          // make the real file unopenable. Ask first: fail closed on decline,
          // drop the unreadable draft and open from disk on consent.
          const openAnyway = await askConfirm(
            "A recovery draft for this file could not be read (it may be damaged).\n\nOpen the file from disk anyway? The unreadable draft will be removed.",
            "Open from disk",
            "Cancel",
          );
          if (!openAnyway) {
            throw new SceneParseError("Recovery draft could not be read; it was preserved.");
          }
          await platform.draftDelete(path);
        }
      }

      const doc: Doc = {
        id: uid(),
        path,
        name: fileNameOf(path),
        formatId: format.id,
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
      json: input.json,
      originViewId: input.viewId,
      timer,
    });
  }

  /** Editable-view guard shared by scene and text change paths. Fails closed:
      only a registered tab of this document that is currently editable may write. */
  function canEditView(docId: string, viewId: string): boolean {
    if (!get().docs[docId]) return false;
    const tabs = useWorkspace.getState().tabs;
    const tabId = viewId.startsWith("view_") ? viewId.slice(5) : null;
    if (!tabId || !tabs[tabId] || tabs[tabId].docId !== docId) return false;
    return editableTabForDoc(tabs, docId) === tabId;
  }

  async function saveDocument(docId: string): Promise<boolean> {
    const doc = get().docs[docId];
    if (!doc || !doc.path) return false;
    get().flush(docId);
    const fresh = get().docs[docId];
    if (!fresh) return false;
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
      get().flush(docId);
      const latest = get().docs[docId];
      if (!latest) return true;
      const dirty = canonicalJson(latest.json) !== canonicalJson(fresh.json);
      set({
        docs: {
          ...get().docs,
          [docId]: { ...latest, savedJson: fresh.json, dirty, mtime: info?.mtimeMs ?? Date.now(), externalModified: false },
        },
      });
      if (dirty) syncDraft(docId);
      else await serializeDraft(docId, () => platform.draftDelete(fresh.path));
      await platform.addRecentFile(fresh.path);
      return true;
    } catch (err) {
      set({ error: `Save failed: ${String(err)}` });
      return false;
    }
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
        const scene = sceneFormat.load(contents);
        const doc: Doc = {
          id: uid(),
          path,
          name,
          formatId: sceneFormat.id,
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

    /** Browser-mode drop ingestion: format routed by the file's extension. */
    openText(contents, name) {
      try {
        const format = getDocumentFormatForPath(name);
        const scene = format.load(contents);
        const doc: Doc = {
          id: uid(),
          path: "",
          name,
          formatId: format.id,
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
        const msg = `Could not open dropped file: ${String(err)}`;
        set({ error: msg });
        return { docId: "", alreadyOpen: false, error: msg };
      }
    },

    applyChange(docId, input) {
      // Ignore callbacks from an editor view that has already been removed.
      if (!canEditView(docId, input.viewId)) return false;
      scheduleCommit(docId, input);
      return true;
    },

    applyText(docId, text, viewId) {
      const doc = get().docs[docId];
      if (!doc || doc.formatId !== "mermaid" || !canEditView(docId, viewId)) return false;
      scheduleCommit(docId, {
        viewId,
        elements: [],
        appState: {},
        files: {},
        json: text,
      });
      return true;
    },

    flush(docId) {
      commitPending(docId);
    },

    save(docId) {
      return serializeSave(docId, () => saveDocument(docId));
    },

    rename(docId, rawName) {
      return serializeSave(docId, async () => {
        get().flush(docId);
        const doc = get().docs[docId];
        if (!doc?.path) return false;
        const name = rawName.trim();
        if (!name || name === "." || name === ".." || /[/\\\0]/.test(name)) {
          set({ error: "Rename failed: enter a file name without path separators." });
          return false;
        }
        const dot = doc.name.lastIndexOf(".");
        const ext = dot > 0 ? doc.name.slice(dot) : "";
        const next = name.endsWith(ext) ? name : name + ext;
        if (next === doc.name) return false;
        const oldPath = doc.path;
        const destination = oldPath.slice(0, oldPath.lastIndexOf("/") + 1) + next;
        if (Object.values(get().docs).some((other) => other.id !== docId && other.path === destination)) {
          set({ error: "Rename failed: destination is already open in another document." });
          return false;
        }
        try {
          await platform.rename(oldPath, destination);
        } catch (err) {
          set({ error: `Rename failed: ${String(err)}` });
          return false;
        }
        // The filesystem move is irreversible here: publish its new path
        // before any fallible draft or recents work and never restore stale
        // content captured before the async operation.
        get().flush(docId);
        const latest = get().docs[docId];
        if (!latest) {
          set({ error: `File renamed to ${destination}, but its document was closed during the operation.` });
          return true;
        }
        set({ docs: { ...get().docs, [docId]: { ...latest, path: destination, name: fileNameOf(destination) } } });
        const warnings: string[] = [];
        try {
          await serializeDraft(docId, async () => {
            get().flush(docId);
            const current = get().docs[docId];
            if (current?.dirty) await platform.draftSave(destination, current.json);
            if (!current?.dirty || !platform.sameDraftKey(oldPath, destination)) {
              await platform.draftDelete(oldPath);
            }
          });
          // New edits during draft I/O must be scheduled under the new path.
          get().flush(docId);
          if (get().docs[docId]?.dirty) syncDraft(docId);
        } catch {
          warnings.push("recovery draft could not be synchronized");
        }
        try {
          await platform.removeRecentFile(oldPath);
          await platform.addRecentFile(destination);
        } catch {
          warnings.push("recents could not be synchronized");
        }
        if (warnings.length) set({ error: `File renamed, but ${warnings.join(" and ")}.` });
        return true;
      });
    },

    saveAs(docId, path) {
      return serializeSave(docId, async () => {
      const doc = get().docs[docId];
      if (!doc || !path) return false;
      try {
      if (getDocumentFormatForPath(path).id !== doc.formatId) {
        set({ error: "Save As failed: destination extension must match the document format." });
        return false;
      }
      const destination = await platform.canonicalize(path);
      if (getDocumentFormatForPath(destination).id !== doc.formatId) {
        set({ error: "Save As failed: destination extension must match the document format." });
        return false;
      }
      if (destination === doc.path) return saveDocument(docId);
      if (Object.values(get().docs).some((other) => other.id !== docId && other.path === destination)) {
        set({ error: "Save As failed: destination is already open in another document." });
        return false;
      }
      get().flush(docId);
      const fresh = get().docs[docId];
      if (!fresh) return false;
        await platform.saveTextAtomic(destination, fresh.json);
        const info = await platform.fileInfo(destination);
        get().flush(docId);
        const latest = get().docs[docId];
        if (!latest) return true;
        const dirty = canonicalJson(latest.json) !== canonicalJson(fresh.json);
        set({
          docs: {
            ...get().docs,
            [docId]: {
              ...latest,
              path: destination,
              name: fileNameOf(destination),
              savedJson: fresh.json,
              dirty,
              mtime: info?.mtimeMs ?? Date.now(),
              externalModified: false,
            },
          },
        });
        // The draft at the OLD path is superseded by the destination file.
        // Remove it unconditionally so reopening the old file cannot
        // resurrect phantom "unsaved" changes that are already saved elsewhere.
        await serializeDraft(docId, () => platform.draftDelete(doc.path));
        if (dirty) syncDraft(docId);
        await platform.addRecentFile(destination);
        return true;
      } catch (err) {
        set({ error: `Save As failed: ${String(err)}` });
        return false;
      }
      });
    },

    async saveActive() {
      const id = activeDocId();
      if (!id) return false;
      return get().save(id);
    },

    async closeDoc(docId) {
      // A close must not discard/reopen the session while a save or rename
      // is moving its backing file.
      const inFlight = saveQueues.get(docId);
      if (inFlight) await inFlight.catch(() => false);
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
          get().flush(docId);
          if (get().docs[docId]?.dirty) return; // edits arrived during save
        } else {
          // "Don't Save" — drop the draft so it doesn't resurrect later.
          await serializeDraft(docId, () => platform.draftDelete(fresh.path));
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
        const scene = getDocumentFormat(doc.formatId).load(contents);
        const info = await platform.fileInfo(doc.path);
        await serializeDraft(docId, () => platform.draftDelete(doc.path));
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
    void serializeDraft(docId, () => platform.draftDelete(doc.path)).catch(() => {});
    draftTimers.delete(docId);
    return;
  }
  const timer = setTimeout(() => {
    void serializeDraft(docId, async () => {
      const d = get_docs()[docId];
      if (d?.dirty) await platform.draftSave(d.path, d.json);
    }).catch(() => {});
    draftTimers.delete(docId);
  }, 500);
  draftTimers.set(docId, timer);
}

function get_docs(): Record<string, Doc> {
  return useDocuments.getState().docs;
}
