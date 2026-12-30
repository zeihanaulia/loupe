import { loadScene, serializeScene, type LoadedScene } from "./excalidrawIO";

/** Format logic only. Document sessions remain responsible for safe writes. */
export interface DocumentFormat<Snapshot, Editable = Snapshot> {
  readonly id: string;
  readonly extensions: readonly string[];
  load(contents: string): Snapshot;
  serialize(snapshot: Editable): string;
}

type SceneContent = Pick<LoadedScene, "elements" | "appState" | "files"> & {
  /** Native text payload for source formats (e.g. Mermaid); unused by scenes. */
  json?: string;
};

const excalidrawFormat: DocumentFormat<LoadedScene, SceneContent> = {
  id: "excalidraw",
  extensions: [".excalidraw"],
  load: loadScene,
  serialize: (scene) => serializeScene(scene.elements, scene.appState, scene.files),
};

const MAX_TEXT_LENGTH = 4_000_000;

/**
 * Native Mermaid source (.mmd or .mermaid): the text IS the document. No conversion to a
 * scene — validation rejects binary/NUL payloads so a mislabelled file cannot
 * be opened (and later re-saved) as if it were text.
 */
const mermaidFormat: DocumentFormat<LoadedScene, SceneContent> = {
  id: "mermaid",
  extensions: [".mmd", ".mermaid"],
  load(contents) {
    if (contents.length > MAX_TEXT_LENGTH || contents.includes("\u0000")) {
      throw new Error("Mermaid source is too large or is not valid text.");
    }
    return { elements: [], appState: {}, files: {}, json: contents };
  },
  serialize: (snapshot) => snapshot.json ?? "",
};

export const supportedDocumentFormats = [
  excalidrawFormat,
  mermaidFormat,
] as const;

export function getDocumentFormat(id: string): DocumentFormat<LoadedScene, SceneContent> {
  const format = supportedDocumentFormats.find((candidate) => candidate.id === id);
  if (!format) throw new Error(`Unsupported document format: ${id}`);
  return format;
}

/** Resolve a format from the file extension; unknown types fail visibly. */
export function getDocumentFormatForPath(
  path: string,
): DocumentFormat<LoadedScene, SceneContent> {
  const lower = path.toLowerCase();
  const format = supportedDocumentFormats.find((candidate) =>
    candidate.extensions.some((extension) => lower.endsWith(extension)),
  );
  if (!format) throw new Error(`Unsupported document type: ${path.split(/[\\/]/).pop() ?? path}`);
  return format;
}

export function isExcalidrawPath(path: string): boolean {
  return path.toLowerCase().endsWith(".excalidraw");
}

/** Whether a path's extension matches any registered format. */
export function isSupportedDocumentPath(path: string): boolean {
  const lower = path.toLowerCase();
  return supportedDocumentFormats.some((format) =>
    format.extensions.some((extension) => lower.endsWith(extension)),
  );
}
