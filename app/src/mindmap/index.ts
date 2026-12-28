/**
 * Public mind map API + the automatic layout tick.
 *
 * The tick runs (debounced) after every scene change and keeps the map
 * laid out automatically:
 *   1. heal pasted branch clones (copy/paste),
 *   2. relayout when a topic's text/size changed (inline editing),
 *   3. resolve topic drags (reparent onto another topic, else snap back).
 * Relayouts from the tick use CaptureUpdateAction.NEVER so the undo stack
 * stays free of machine-generated entries; explicit structural commands
 * in ./commands.ts use IMMEDIATELY.
 */
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import { isMindElement } from "./types";
import { computeSignature, relayout, resolveTopicMove } from "./commands";
import { healPastedClones } from "./sanitize";
import { runtime } from "./runtimeState";

const TICK_DEBOUNCE_MS = 250;
const MOVE_DEBOUNCE_MS = 160;

export function scheduleMindmapTick(api: ExcalidrawImperativeAPI): void {
  if (runtime.timer) clearTimeout(runtime.timer);
  runtime.timer = setTimeout(() => {
    runtime.timer = null;
    void runTick(api);
  }, TICK_DEBOUNCE_MS);
}

function positionsDiffer(api: ExcalidrawImperativeAPI): boolean {
  const elements = api.getSceneElements();
  for (const el of elements) {
    const meta = (el as { customData?: Record<string, unknown> }).customData
      ?.mindmap as { kind?: string; topicId?: string } | undefined;
    if (meta?.kind !== "topic" || typeof meta.topicId !== "string") continue;
    const last = runtime.positions.get(meta.topicId);
    if (!last) return true;
    if (Math.abs(last.x - el.x) > 1 || Math.abs(last.y - el.y) > 1) return true;
  }
  return false;
}

async function runTick(api: ExcalidrawImperativeAPI): Promise<void> {
  try {
    let elements = api.getSceneElements() as ExcalidrawElement[];
    if (!elements.some(isMindElement)) {
      runtime.signature = null;
      runtime.positions.clear();
      return;
    }

    // 1) copy/paste produced duplicated topic metadata → heal it
    const healed = healPastedClones(elements);
    if (healed.changed) {
      api.updateScene({
        // cast: Excalidraw's imperative API requires its internal Ordered
        // element type; plain ExcalidrawElement (incl. our factory output)
        // is accepted at runtime and normalized on save/restore.
        elements: healed.elements as never,
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      elements = healed.elements;
    }

    // 2) text/size edits → automatic relayout (fluid layout)
    const sig = computeSignature(elements);
    if (runtime.signature === null || sig !== runtime.signature) {
      await relayout(api, CaptureUpdateAction.NEVER);
      return;
    }

    // 3) moved topics → reparent on drop target, else snap back
    if (positionsDiffer(api)) {
      if (runtime.moveTimer) clearTimeout(runtime.moveTimer);
      runtime.moveTimer = setTimeout(() => {
        runtime.moveTimer = null;
        void resolveTopicMove(api).catch((err) =>
          console.warn("[mindmap] drop resolution failed:", err),
        );
      }, MOVE_DEBOUNCE_MS);
    }
  } catch (err) {
    console.warn("[mindmap] tick failed:", err);
  }
}

export * from "./types";
export {
  addChild,
  addSibling,
  createMindMap,
  deleteBranch,
  exportOutline,
  importOutline,
  recolorBranch,
  relayout,
  reparent,
  selectedTopicId,
  selectedTopicIds,
  setDirection,
  setStrategy,
  setTopicDecorations,
  syncMindContext,
  toggleCollapse,
  currentTopicId,
  topicAtPoint,
  buildAll,
  getMapMeta,
} from "./commands";
export { treeToOutline, markdownToOutline, opmlToOutline, outlineToMarkdown, outlineToOpml, type OutlineNode } from "./outline";
export { BRANCH_PALETTE, ROOT_STYLE } from "./colors";
export { measureTopic, displayText } from "./measure";
