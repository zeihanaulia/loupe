import { isTauri, platform } from "./platform";
import { openPaths } from "./actions";
import { loadScene } from "./excalidrawIO";
import { useDocuments } from "../store/documents";

/**
 * Native smoke hook — active ONLY when the environment variable
 * `LOUPE_SMOKE_SAVE` is set (set/unset by scripts/native-smoke.sh).
 *
 * It drives the REAL pipeline end to end inside the bundled app:
 * open path → apply change → flush → save → Rust `save_text_atomic` +
 * `file_info`. The smoke script then verifies the bytes on disk changed
 * and no `.tmp` file was left behind. In normal runs the variable is
 * absent and this function does nothing.
 */
export async function runNativeSmokeHook(): Promise<void> {
  if (!isTauri) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const target = await invoke<string | null>("smoke_save_target");
    if (!target) return;

    // canonicalize: LaunchServices hands /private/tmp/... while the env var
    // holds /tmp/... — doc.path is canonical, so compare canonically.
    const path = await platform.canonicalize(target);
    await openPaths([path]);
    const before = useDocuments.getState();
    const doc = Object.values(before.docs).find((d) => d.path === path);
    if (!doc) return;

    // Mutate the scene through the same change pipeline real edits use.
    const raw = JSON.parse(doc.json) as {
      type: string;
      version: number;
      elements: Array<Record<string, unknown>>;
      appState?: unknown;
      files?: unknown;
    };
    if (!raw.elements.length) return;
    raw.elements[0].x = 777;
    raw.elements[0].version = ((raw.elements[0].version as number) ?? 0) + 1;
    const scene = loadScene(JSON.stringify(raw));

    useDocuments.getState().applyChange(doc.id, {
      viewId: "smoke",
      elements: scene.elements,
      appState: scene.appState,
      files: scene.files,
    });
    await new Promise((r) => setTimeout(r, 400)); // commit debounce
    useDocuments.getState().flush(doc.id);
    await useDocuments.getState().save(doc.id);
  } catch (err) {
    console.warn("[smoke] hook failed:", err);
  }
}
