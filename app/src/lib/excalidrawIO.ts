/**
 * Loading / validating / serializing .excalidraw documents using the
 * official Excalidraw APIs (never hand-roll the format).
 *
 * Note: the official shallow validator (`isValidExcalidrawData`) is not part
 * of the package's public runtime exports (subpath exports are types-only),
 * so we do the same shallow shape check here and then hand off to the
 * official `restore()` — which repairs bindings and fills defaults — exactly
 * the path excalidraw.com uses on load.
 */
import { restore, serializeAsJSON } from "@excalidraw/excalidraw";
import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

export interface LoadedScene {
  elements: readonly ExcalidrawElement[];
  appState: Partial<AppState>;
  files: BinaryFiles;
  json: string;
}

export class SceneParseError extends Error {}

/**
 * Parse + restore a .excalidraw file body.
 * Throws SceneParseError for unusable files so callers can show an
 * error state instead of crashing.
 */
export function loadScene(contents: string): LoadedScene {
  let raw: unknown;
  try {
    raw = JSON.parse(contents);
  } catch {
    throw new SceneParseError("File is not valid JSON.");
  }
  const data = raw as {
    type?: unknown;
    version?: unknown;
    elements?: unknown;
    appState?: unknown;
    files?: unknown;
  };
  if (
    !data ||
    typeof data !== "object" ||
    !Array.isArray(data.elements) ||
    (data.type !== undefined && data.type !== "excalidraw")
  ) {
    throw new SceneParseError("File is not an Excalidraw document.");
  }
  // Compatibility policy: unversioned documents and versions 1–2 are accepted.
  // Never open a future or malformed version as editable: saving it could
  // silently rewrite fields this version of Loupe does not understand.
  if (data.version !== undefined && data.version !== 1 && data.version !== 2) {
    throw new SceneParseError("Unsupported Excalidraw document version.");
  }

  let restored;
  try {
    restored = restore(
      {
        elements: data.elements as ExcalidrawElement[],
        appState: data.appState as Partial<AppState>,
        files: (data.files ?? {}) as BinaryFiles,
      },
      null,
      null,
    );
  } catch {
    throw new SceneParseError("Document could not be restored.");
  }
  if (!restored?.elements) {
    throw new SceneParseError("Document could not be restored.");
  }
  const files = (restored.files ?? {}) as BinaryFiles;
  return {
    elements: restored.elements,
    appState: (restored.appState ?? {}) as Partial<AppState>,
    files,
    // Round-trip through the official serializer so `json` always equals
    // what a save would write (stable dirty comparison).
    json: serializeAsJSON(restored.elements, restored.appState ?? {}, files, "local"),
  };
}

/** Serialize a scene exactly as it would be written to disk. */
export function serializeScene(
  elements: readonly ExcalidrawElement[],
  appState: Partial<AppState>,
  files: BinaryFiles,
): string {
  return serializeAsJSON(elements, appState, files, "local");
}

/**
 * Order-insensitive JSON form. The official serializer preserves the KEY
 * ORDER of whatever appState/objects it receives, so a scene loaded via
 * restore() and the same scene re-serialized from onChange() can produce
 * different STRINGS with identical content — comparing them raw marked
 * freshly opened documents dirty. Compare canonically instead.
 */
export function canonicalJson(value: string): string {
  try {
    return JSON.stringify(sortKeys(JSON.parse(value)));
  } catch {
    return value;
  }
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortKeys((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

export function fileNameOf(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}
