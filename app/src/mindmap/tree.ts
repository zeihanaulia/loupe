import type { TopicMeta } from "./types";
import { topicMeta } from "./types";

/** A topic node in the layout tree (built from scene elements). */
export interface MindNode {
  topicId: string;
  /** Id of the rectangle container element. */
  elementId: string;
  text: string;
  icon?: string;
  width: number;
  height: number;
  depth: number;
  order: number;
  collapsed: boolean;
  parentId: string | null;
  branchColor?: string;
  branchFill?: string;
  meta: TopicMeta;
  children: MindNode[];
}

export interface BuiltTree {
  mapId: string;
  root: MindNode;
  /** All nodes incl. root, in pre-order. */
  nodes: MindNode[];
  byId: Map<string, MindNode>;
}

interface RawTopic {
  meta: TopicMeta;
  elementId: string;
  text: string;
}

/**
 * Build the tree for one map from scene elements.
 * Returns null when the root is missing or the structure is corrupt.
 */
export function buildTree(
  mapId: string,
  rawTopics: RawTopic[],
  sizes: Map<string, { width: number; height: number }>,
): BuiltTree | null {
  if (rawTopics.length === 0) return null;

  const byId = new Map<string, MindNode>();
  for (const raw of rawTopics) {
    const size = sizes.get(raw.elementId) ?? { width: 160, height: 48 };
    byId.set(raw.meta.topicId, {
      topicId: raw.meta.topicId,
      elementId: raw.elementId,
      text: raw.text,
      icon: raw.meta.icon,
      width: size.width,
      height: size.height,
      depth: raw.meta.depth,
      order: raw.meta.order,
      collapsed: raw.meta.collapsed,
      parentId: raw.meta.parentId,
      branchColor: raw.meta.branchColor,
      branchFill: raw.meta.branchFill,
      meta: raw.meta,
      children: [],
    });
  }

  let root: MindNode | null = null;
  for (const node of byId.values()) {
    if (node.parentId === null) {
      if (root) return null; // two roots → corrupt
      root = node;
      continue;
    }
    const parent = byId.get(node.parentId);
    if (!parent) return null; // orphan → corrupt (fail safe, skip map)
    parent.children.push(node);
  }
  if (!root) return null;

  // Guard against cycles (corrupt/hand-edited files): detect via visited set.
  const visited = new Set<string>();
  const visit = (n: MindNode): boolean => {
    if (visited.has(n.topicId)) return false;
    visited.add(n.topicId);
    for (const c of n.children) if (!visit(c)) return false;
    return true;
  };
  if (!visit(root)) return null;

  const nodes: MindNode[] = [];
  const collect = (n: MindNode) => {
    nodes.push(n);
    n.children.sort((a, b) => a.order - b.order);
    n.children.forEach(collect);
  };
  collect(root);

  return { mapId, root, nodes, byId };
}

/** Extract raw topics for every map present in a scene. */
export function groupTopics(
  elements: readonly unknown[],
): Map<string, Array<{ meta: TopicMeta; elementId: string; text: string }>> {
  const maps = new Map<
    string,
    Array<{ meta: TopicMeta; elementId: string; text: string }>
  >();
  for (const el of elements) {
    const e = el as {
      id: string;
      type: string;
      containerId?: string | null;
      text?: string;
    };
    const meta = topicMeta(el);
    if (!meta) continue;
    const list = maps.get(meta.mapId) ?? [];
    list.push({ meta, elementId: e.id, text: "" });
    maps.set(meta.mapId, list);
  }
  return maps;
}

/**
 * Collect topics WITH their label text: labels live in bound text elements
 * (containerId → topic rectangle).
 */
export function collectTopics(elements: readonly unknown[]): Map<
  string,
  Array<{ meta: TopicMeta; elementId: string; text: string }>
> {
  const textByContainer = new Map<string, string>();
  for (const el of elements) {
    const e = el as { containerId?: string | null; type?: string; text?: string };
    if (e.type === "text" && e.containerId && typeof e.text === "string") {
      textByContainer.set(e.containerId, e.text);
    }
  }
  const maps = new Map<
    string,
    Array<{ meta: TopicMeta; elementId: string; text: string }>
  >();
  for (const el of elements) {
    const e = el as { id: string };
    const meta = topicMeta(el);
    if (!meta) continue;
    const list = maps.get(meta.mapId) ?? [];
    list.push({
      meta,
      elementId: e.id,
      text: textByContainer.get(e.id) ?? "",
    });
    maps.set(meta.mapId, list);
  }
  return maps;
}
