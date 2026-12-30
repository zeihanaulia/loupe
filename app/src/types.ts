import type {
  AppState,
  BinaryFiles,
} from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

export type { AppState, BinaryFiles, ExcalidrawElement };

export type SceneElements = readonly ExcalidrawElement[];
export type SceneFiles = BinaryFiles;

/** Persisted document state (one per opened file). */
export interface Doc {
  id: string;
  /** Absolute path on disk. Always set — Loupe v1 only opens existing files. */
  path: string;
  /** Display name (file name without directory). */
  name: string;
  /** Registered format id (`excalidraw` | `mermaid`); selects parser/editor. */
  formatId: string;
  elements: SceneElements;
  appState: Partial<AppState>;
  files: SceneFiles;
  /** Debounced serialization of the current scene (source of truth for dirty). */
  json: string;
  /** `json` as of the last successful save/open. */
  savedJson: string;
  dirty: boolean;
  /** Bumped whenever `elements`/`files` change; used to sync multiple views. */
  dataVersion: number;
  /** View (pane instance) that produced the last change — avoids echo loops. */
  originViewId: string | null;
  /** File mtime (epoch ms) as of last open/save/stat. */
  mtime: number | null;
  /** True when disk mtime differs from `mtime` — never overwrite silently. */
  externalModified: boolean;
}

export interface TabState {
  id: string;
  docId: string;
}

export interface GroupState {
  id: string;
  tabIds: string[];
  activeTabId: string | null;
}

export interface WorkspaceSnapshot {
  groups: GroupState[];
  tabs: Record<string, TabState>;
  activeGroupId: string;
  orientation: "horizontal" | "vertical";
  sizes: number[];
}

export type SplitOrientation = "horizontal" | "vertical";

/** Shape accepted by `hydrate` (workspace restore from disk). */
export type WorkspaceRestore = WorkspaceSnapshot;

/** Result of opening a path: which doc, and whether it already existed. */
export interface OpenResult {
  docId: string;
  alreadyOpen: boolean;
  error?: string;
}
