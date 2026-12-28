/**
 * Versioned mind map document model.
 *
 * Mind maps live INSIDE ordinary Excalidraw elements: each topic is a
 * rectangle container (+ bound text) and each connector is an arrow, both
 * carrying `customData.mindmap`. Round-trip through the official
 * serialize/restore pipeline is proven by customDataRoundTrip.test.ts.
 */

export type MindDirection = "right" | "left" | "bilateral" | "top" | "bottom";
export type MindLayoutStrategy = "tree" | "elk";

/** Bump when the shape of the metadata changes; add a migration in validate.ts. */
export const MINDMAP_META_VERSION = 1;

export interface TopicMeta {
  v: number;
  kind: "topic";
  mapId: string;
  topicId: string;
  parentId: string | null;
  /** Sibling order within the parent (ascending). */
  order: number;
  depth: number;
  collapsed: boolean;
  /** Subtree stashed while collapsed — restored verbatim on expand. */
  collapsedSubtree?: CollapsedSubtree;
  /** Automatic/manual branch color (stroke + light fill pair). */
  branchColor?: string;
  branchFill?: string;
  icon?: string;
  note?: string;
  attachment?: { name: string; url?: string };
}

export interface ConnectorMeta {
  v: number;
  kind: "connector";
  mapId: string;
  from: string; // topicId
  to: string; // topicId
}

export interface MapMeta {
  v: number;
  direction: MindDirection;
  strategy: MindLayoutStrategy;
}

/** A topic as stored while its branch is collapsed. */
export interface CollapsedSubtree {
  version: number;
  nodes: CollapsedNode[];
}

export interface CollapsedNode {
  topicId: string;
  parentId: string | null;
  order: number;
  depth: number;
  text: string;
  collapsed: boolean;
  /** Preserved when the stashed node was itself collapsed. */
  collapsedSubtree?: CollapsedSubtree;
  branchColor?: string;
  branchFill?: string;
  icon?: string;
  note?: string;
  link?: string;
  attachment?: { name: string; url?: string };
}

export type MindData = TopicMeta | ConnectorMeta;

export const DIRECTIONS: MindDirection[] = [
  "right",
  "left",
  "bilateral",
  "top",
  "bottom",
];

/* ---------------- element helpers ---------------- */

interface MinimalElement {
  id: string;
  type: string;
  containerId?: string | null;
  customData?: Record<string, unknown>;
}

/** Safely read + validate the mind map metadata of an element. */
export function mindMeta(el: unknown): MindData | null {
  const e = el as MinimalElement;
  const raw = (e?.customData as Record<string, unknown> | undefined)?.mindmap;
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Record<string, unknown>;
  if (m.v !== MINDMAP_META_VERSION) return null; // unknown version → ignore
  if (m.kind === "topic") {
    if (
      typeof m.mapId === "string" &&
      typeof m.topicId === "string" &&
      (m.parentId === null || typeof m.parentId === "string") &&
      typeof m.order === "number" &&
      typeof m.collapsed === "boolean"
    ) {
      return m as unknown as TopicMeta;
    }
    return null;
  }
  if (
    m.kind === "connector" &&
    typeof m.mapId === "string" &&
    typeof m.from === "string" &&
    typeof m.to === "string"
  ) {
    return m as unknown as ConnectorMeta;
  }
  return null;
}

export function topicMeta(el: unknown): TopicMeta | null {
  const m = mindMeta(el);
  return m && m.kind === "topic" ? m : null;
}

export function connectorMeta(el: unknown): ConnectorMeta | null {
  const m = mindMeta(el);
  return m && m.kind === "connector" ? m : null;
}

export function isMindElement(el: unknown): boolean {
  return mindMeta(el) !== null;
}

/** Map meta is stored on the root topic (parentId === null). */
export function mapMetaOf(topics: readonly unknown[]): MapMeta | null {
  for (const el of topics) {
    const t = topicMeta(el);
    if (t && t.parentId === null) {
      const raw = (el as MinimalElement).customData?.mindmap as Record<
        string,
        unknown
      >;
      const map = raw.map as MapMeta | undefined;
      if (map && map.v === MINDMAP_META_VERSION) return map;
    }
  }
  return null;
}
