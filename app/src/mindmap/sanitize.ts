/**
 * Copy/paste healing: duplicating a branch (⌘C/⌘V) copies `customData`
 * verbatim, which would create two topics with the same `topicId`.
 *
 * Excalidraw always regenerates ELEMENT ids on paste, so a clone is
 * detectable as a topic rectangle whose id is not the canonical
 * `mmT_<topicId>`. Clones get fresh topic ids; their parent links and
 * connectors are remapped; duplicate connectors are dropped.
 */
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { connectorMeta, topicMeta } from "./types";
import { connectorId, topicRectId, topicTextId } from "./elements";

let healCounter = 0;
function freshId(): string {
  healCounter += 1;
  return `t${Date.now().toString(36)}${healCounter.toString(36)}`;
}

export interface HealResult {
  elements: ExcalidrawElement[];
  changed: boolean;
}

export function healPastedClones(
  elements: readonly ExcalidrawElement[],
): HealResult {
  // Pass 1 — find cloned topic rectangles and assign fresh topic ids.
  const remap = new Map<string, string>(); // old topicId → new topicId (clones only)
  const cloneOldIds = new Set<string>(); // old topicIds that had a clone
  const seen = new Set<string>();

  const plan = new Map<string, string>(); // elementId → new topicId
  for (const el of elements) {
    const meta = topicMeta(el);
    if (!meta || el.type !== "rectangle") continue;
    const canonical = topicRectId(meta.topicId);
    const isClone = el.id !== canonical || seen.has(meta.topicId);
    if (isClone) {
      const newTopicId = freshId();
      plan.set(el.id, newTopicId);
      if (!remap.has(meta.topicId)) remap.set(meta.topicId, newTopicId);
      cloneOldIds.add(meta.topicId);
    }
    seen.add(meta.topicId);
  }

  // Also handle cloned connectors (non-canonical element id).
  const connectorPlan = new Map<string, { from: string; to: string }>();
  const seenEdges = new Set<string>();
  for (const el of elements) {
    const meta = connectorMeta(el);
    if (!meta) continue;
    const canonical = connectorId(meta.mapId, meta.from, meta.to);
    const edgeKey = `${meta.mapId}|${meta.from}|${meta.to}`;
    if (el.id !== canonical || seenEdges.has(edgeKey)) {
      const from = remap.get(meta.from) ?? meta.from;
      const to = remap.get(meta.to) ?? meta.to;
      connectorPlan.set(el.id, { from, to });
    }
    seenEdges.add(edgeKey);
  }

  if (plan.size === 0 && connectorPlan.size === 0) {
    return { elements: elements as ExcalidrawElement[], changed: false };
  }

  // Pass 2 — rewrite elements.
  const textRenames = new Map<string, { oldContainer: string; newContainer: string; newTextId: string }>();
  for (const [elementId, newTopicId] of plan) {
    textRenames.set(elementId, {
      oldContainer: elementId,
      newContainer: topicRectId(newTopicId),
      newTextId: topicTextId(newTopicId),
    });
  }

  const out: ExcalidrawElement[] = [];
  for (const el of elements) {
    let next: ExcalidrawElement = el;

    const tMeta = topicMeta(el);
    if (tMeta && plan.has(el.id)) {
      const newTopicId = plan.get(el.id)!;
      const cd = (el as unknown as { customData: Record<string, unknown> })
        .customData;
      next = {
        ...el,
        id: topicRectId(newTopicId),
        customData: {
          ...cd,
          mindmap: { ...(cd.mindmap as object), topicId: newTopicId },
        },
      } as ExcalidrawElement;
    }

    // parentId remap applies to clones (their ids were renamed above).
    // Note: `remap` keeps the first fresh id per source topic — correct for
    // a single paste (the normal case); pasting the same branch twice in a
    // row maps both to the first copy's subtree (accepted v1 limitation).
    const nMeta = topicMeta(next);
    if (nMeta && plan.has(el.id) && nMeta.parentId) {
      const mapped = remap.get(nMeta.parentId);
      if (mapped) {
        const cd = (next as unknown as { customData: Record<string, unknown> })
          .customData;
        next = {
          ...next,
          customData: {
            ...cd,
            mindmap: { ...(cd.mindmap as object), parentId: mapped },
          },
        } as ExcalidrawElement;
      }
    }

    // cloned connectors: remap endpoints; drop the clone when the edge
    // already exists in the scene.
    const cMeta = connectorMeta(el);
    if (cMeta && connectorPlan.has(el.id)) {
      const { from, to } = connectorPlan.get(el.id)!;
      const canonicalId = connectorId(cMeta.mapId, from, to);
      const edgeExists = elements.some((x) => x.id === canonicalId);
      if (edgeExists) continue;
      const cd = (el as unknown as { customData: Record<string, unknown> })
        .customData;
      next = {
        ...el,
        id: canonicalId,
        customData: {
          ...cd,
          mindmap: { ...(cd.mindmap as object), from, to },
        },
      } as ExcalidrawElement;
    }

    // bound texts of renamed topics follow their container
    if (next.type === "text" && (next as { containerId?: string | null }).containerId) {
      const containerId = (next as { containerId: string }).containerId;
      const rename = textRenames.get(containerId);
      if (rename) {
        next = {
          ...next,
          id: rename.newTextId,
          containerId: rename.newContainer,
        } as ExcalidrawElement;
      }
    }

    out.push(next);
  }

  return { elements: out, changed: true };
}
