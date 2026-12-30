/**
 * Platform abstraction: real Tauri backend in the desktop app, browser
 * fallback (localStorage-backed fake FS) for Vitest/Playwright.
 *
 * Only user-file operations go through Rust commands (atomic writes, mtime);
 * drafts use the Tauri FS plugin; recents/workspace use the Tauri Store plugin.
 */

export const isTauri: boolean =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface FileInfo {
  mtimeMs: number;
  size: number;
}

export interface LoupePlatform {
  readText(path: string): Promise<string>;
  saveTextAtomic(path: string, contents: string): Promise<void>;
  saveBytesAtomic(path: string, data: Uint8Array): Promise<void>;
  fileInfo(path: string): Promise<FileInfo | null>;
  /** Resolve symlinks so /tmp/x and /private/tmp/x are the SAME document. */
  canonicalize(path: string): Promise<string>;
  /** Native multi-select open dialog; returns null when cancelled. */
  openFileDialog(opts?: { extensions?: string[] }): Promise<string[] | null>;
  /** Native save dialog; returns null when cancelled. */
  saveFileDialog(suggestedName: string): Promise<string | null>;
  alert(message: string): Promise<void>;
  recentFiles(): Promise<string[]>;
  addRecentFile(path: string): Promise<void>;
  removeRecentFile(path: string): Promise<void>;
  /** True rename: move on disk; refuses to overwrite an existing destination. */
  rename(src: string, dst: string): Promise<void>;
  workspaceSnapshot(): Promise<string | null>;
  saveWorkspaceSnapshot(json: string): Promise<void>;
  revealInFinder(path: string): Promise<void>;
  onFileOpened(cb: (paths: string[]) => void): Promise<() => void>;
  pendingFiles(): Promise<string[]>;
  /** Drafts (crash recovery) — keyed by file path. */
  draftSave(key: string, contents: string): Promise<void>;
  draftLoad(key: string): Promise<string | null>;
  draftDelete(key: string): Promise<void>;
  /** True if two document paths address the same platform draft. */
  sameDraftKey(a: string, b: string): boolean;
  /** Test hooks — only implemented by the browser platform. */
  __seed?(path: string, contents: string): void;
  __touch?(path: string): void;
}

/* ------------------------------------------------------------------ */
/* Browser / test fallback: localStorage-backed fake FS               */
/* ------------------------------------------------------------------ */

const FS_KEY = "loupe.fs";
const META_KEY = "loupe.fs.meta";
const RECENT_KEY = "loupe.recent";
const WORKSPACE_KEY = "loupe.workspace";
const DRAFT_PREFIX = "loupe.draft.";

type FakeFs = Record<string, string>;
type FakeMeta = Record<string, { mtimeMs: number }>;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

const fs = {
  all(): FakeFs {
    return readJson<FakeFs>(FS_KEY, {});
  },
  meta(): FakeMeta {
    return readJson<FakeMeta>(META_KEY, {});
  },
  write(path: string, contents: string) {
    const all = fs.all();
    all[path] = contents;
    writeJson(FS_KEY, all);
    const meta = fs.meta();
    meta[path] = { mtimeMs: Date.now() };
    writeJson(META_KEY, meta);
  },
  /** Test hook: seed without changing mtime afterwards. */
  seed(path: string, contents: string) {
    const all = fs.all();
    all[path] = contents;
    writeJson(FS_KEY, all);
    const meta = fs.meta();
    if (!meta[path]) meta[path] = { mtimeMs: Date.now() };
    writeJson(META_KEY, meta);
  },
  /** Test hook: bump mtime to simulate external modification. */
  touch(path: string) {
    const meta = fs.meta();
    meta[path] = { mtimeMs: Date.now() + 10_000 };
    writeJson(META_KEY, meta);
  },
};

const fileOpenedListeners: Array<(paths: string[]) => void> = [];
let queuedOpenDialog: string[] | null = null;

export const browserPlatform: LoupePlatform = {
  async readText(path) {
    const all = fs.all();
    if (!(path in all)) throw new Error(`File not found: ${path}`);
    return all[path];
  },
  async saveTextAtomic(path, contents) {
    fs.write(path, contents);
  },
  async saveBytesAtomic(path, data) {
    // Store as latin1-ish string is lossy; use base64 for binary in fake FS.
    let bin = "";
    for (let i = 0; i < data.length; i++) bin += String.fromCharCode(data[i]);
    fs.write(path, `base64:${btoa(bin)}`);
  },
  async canonicalize(path) {
    return path; // browser fake-FS paths are already literal
  },
  async fileInfo(path) {
    const meta = fs.meta()[path];
    if (!meta) return null;
    const all = fs.all();
    const size = (all[path] ?? "").length;
    return { mtimeMs: meta.mtimeMs, size };
  },
  async openFileDialog() {
    // Browser mode: tests queue a result through window.__loupe.__queueOpenDialog.
    const queued = queuedOpenDialog;
    queuedOpenDialog = null;
    return queued;
  },
  async saveFileDialog(suggestedName) {
    return `/downloads/${suggestedName}`;
  },
  async alert(message) {
    window.alert(message);
  },
  async recentFiles() {
    return readJson<string[]>(RECENT_KEY, []);
  },
  async addRecentFile(path) {
    const list = readJson<string[]>(RECENT_KEY, []).filter((p) => p !== path);
    list.unshift(path);
    writeJson(RECENT_KEY, list.slice(0, 12));
  },
  async removeRecentFile(path) {
    writeJson(RECENT_KEY, readJson<string[]>(RECENT_KEY, []).filter((p) => p !== path));
  },
  async rename(src, dst) {
    const all = fs.all();
    if (!(src in all)) throw new Error(`File not found: ${src}`);
    if (dst in all) throw new Error("Destination already exists.");
    const meta = fs.meta();
    all[dst] = all[src];
    delete all[src];
    writeJson(FS_KEY, all);
    // A real rename preserves the file's modification time.
    meta[dst] = meta[src] ?? { mtimeMs: Date.now() };
    delete meta[src];
    writeJson(META_KEY, meta);
  },
  async workspaceSnapshot() {
    return localStorage.getItem(WORKSPACE_KEY);
  },
  async saveWorkspaceSnapshot(json) {
    localStorage.setItem(WORKSPACE_KEY, json);
  },
  async revealInFinder() {
    /* no-op in browser */
  },
  async onFileOpened(cb) {
    fileOpenedListeners.push(cb);
    return () => {
      const i = fileOpenedListeners.indexOf(cb);
      if (i >= 0) fileOpenedListeners.splice(i, 1);
    };
  },
  async pendingFiles() {
    const pending = readJson<string[]>("loupe.pending", []);
    writeJson("loupe.pending", []);
    return pending;
  },
  async draftSave(key, contents) {
    localStorage.setItem(DRAFT_PREFIX + key, contents);
  },
  async draftLoad(key) {
    return localStorage.getItem(DRAFT_PREFIX + key);
  },
  async draftDelete(key) {
    localStorage.removeItem(DRAFT_PREFIX + key);
  },
  sameDraftKey: (a, b) => a === b,
  /* test hooks (browser only) */
  __seed: (path, contents) => fs.seed(path, contents),
  __touch: (path) => fs.touch(path),
};

/* ------------------------------------------------------------------ */
/* Tauri implementation                                               */
/* ------------------------------------------------------------------ */

async function tauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

function encodeBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export const tauriPlatform: LoupePlatform = {
  readText: (path) => tauri<string>("read_text", { path }),
  saveTextAtomic: (path, contents) =>
    tauri<void>("save_text_atomic", { path, contents }),
  saveBytesAtomic: async (path, data) => {
    await tauri<void>("save_bytes_b64", {
      path,
      data: encodeBase64(data),
    });
  },
  fileInfo: (path) => tauri<FileInfo | null>("file_info", { path }),
  canonicalize: (path) => tauri<string>("canonical_path", { path }),
  async openFileDialog(opts) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const extensions = opts?.extensions ?? ["excalidraw", "mmd", "mermaid"];
    const result = await open({
      multiple: true,
      filters: [{ name: "Files", extensions }],
    });
    if (!result) return null;
    return Array.isArray(result) ? result : [result];
  },
  async saveFileDialog(suggestedName) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    return save({
      defaultPath: suggestedName,
      filters: [{ name: "Documents", extensions: ["excalidraw", "mmd", "mermaid"] }],
    });
  },
  async alert(message) {
    const { message: msg } = await import("@tauri-apps/plugin-dialog");
    await msg(message, { title: "Loupe", kind: "warning" });
  },
  async recentFiles() {
    const { Store } = await import("@tauri-apps/plugin-store");
    const store = await Store.load("loupe.json");
    return (await store.get<string[]>("recent")) ?? [];
  },
  async addRecentFile(path) {
    const { Store } = await import("@tauri-apps/plugin-store");
    const store = await Store.load("loupe.json");
    const list = ((await store.get<string[]>("recent")) ?? []).filter(
      (p) => p !== path,
    );
    list.unshift(path);
    const recent = list.slice(0, 12);
    await store.set("recent", recent);
    await store.save();
    // Keep the native File ▸ Open Recent submenu in sync — FIRE AND FORGET:
    // a menu rebuild must never sit in the save/close critical path (it
    // dispatches to the main thread, where a blocked close flow used to
    // deadlock every subsequent invoke).
    const { invoke } = await import("@tauri-apps/api/core");
    void invoke("set_recent_files", { paths: recent }).catch(() => {
      /* menu rebuild is non-critical */
    });
  },
  async removeRecentFile(path) {
    const { Store } = await import("@tauri-apps/plugin-store");
    const store = await Store.load("loupe.json");
    const recent = ((await store.get<string[]>("recent")) ?? []).filter(
      (p) => p !== path,
    );
    await store.set("recent", recent);
    await store.save();
    const { invoke } = await import("@tauri-apps/api/core");
    void invoke("set_recent_files", { paths: recent }).catch(() => {
      /* menu rebuild is non-critical */
    });
  },
  rename: (src, dst) => tauri<void>("rename_file", { src, dst }),
  async workspaceSnapshot() {
    const { Store } = await import("@tauri-apps/plugin-store");
    const store = await Store.load("loupe.json");
    return (await store.get<string>("workspace")) ?? null;
  },
  async saveWorkspaceSnapshot(json) {
    const { Store } = await import("@tauri-apps/plugin-store");
    const store = await Store.load("loupe.json");
    await store.set("workspace", json);
    await store.save();
  },
  async revealInFinder(path) {
    await tauri<void>("reveal_in_finder", { path });
  },
  async onFileOpened(cb) {
    const { listen } = await import("@tauri-apps/api/event");
    const un = await listen<string[]>("file-opened", (ev) => cb(ev.payload));
    return un;
  },
  pendingFiles: () => tauri<string[]>("pending_files"),
  // Atomicity: drafts go through the Rust commands (temp + fsync + rename),
  // matching document saves, so a crash mid-write cannot truncate the draft.
  // draft_load also migrates legacy un-hashed names with a verified copy.
  draftSave: (key, contents) => tauri<void>("draft_save", { key, contents }),
  draftLoad: (key) => tauri<string | null>("draft_load", { key }),
  draftDelete: (key) => tauri<void>("draft_delete", { key }),
  sameDraftKey: (a, b) => nativeDraftFileName(a) === nativeDraftFileName(b),
};

/**
 * Mirror of Rust's `draft_file_name` (src-tauri/src/lib.rs): legacy character
 * flattening plus an FNV-1a 64 hash of the full key. Fixed vectors are
 * asserted here and in the Rust suite so the implementations cannot drift.
 * Used only for `sameDraftKey` — actual reads/writes go through the Rust
 * commands, which own the file names.
 */
export function nativeDraftFileName(key: string): string {
  const flattened = key.replace(/[^a-zA-Z0-9._-]/gu, "_");
  return `${flattened}.${fnv1a64(key)}.json`;
}

function fnv1a64(input: string): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (const byte of new TextEncoder().encode(input)) {
    hash ^= BigInt(byte);
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, "0");
}

export const platform: LoupePlatform = isTauri ? tauriPlatform : browserPlatform;

/** Test hook: queue the result of the next browser-mode open dialog. */
export function __queueOpenDialogResult(paths: string[]): void {
  queuedOpenDialog = paths;
}

/* Test/e2e hooks (browser only) */
declare global {
  interface Window {
    __loupe?: {
      openPaths: (paths: string[]) => void;
      __seedFile: (path: string, contents: string) => void;
      __touchFile: (path: string) => void;
      __emitFileOpened: (paths: string[]) => void;
      __setPending: (paths: string[]) => void;
      __queueOpenDialog: (paths: string[]) => void;
      __state: () => {
        viewFiles: Record<string, { dataURL: string }>;
        docs: Array<{
          name: string;
          path: string;
          dirty: boolean;
          elements: number;
          plainRects?: number;
          mindmap?: {
            topics: number;
            connectors: number;
            direction: string | null;
            labels: string[];
            arrows: Array<{
              x: number;
              y: number;
              width: number;
              height: number;
            }>;
            rects: Array<{
              topicId: string;
              parentId: string | null;
              x: number;
              y: number;
              width: number;
              height: number;
              collapsed: boolean;
            }>;
          } | null;
        }>;
        tabs: number;
        groups: Array<{ id: string; tabs: number; active: string | null }>;
        view?: { scrollX: number; scrollY: number; zoom: number } | null;
      };
    };
  }
}
