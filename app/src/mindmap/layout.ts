/**
 * Mind map layout.
 *
 * Default strategy: d3-hierarchy + d3-flextree (per-node sizing gives
 * collision avoidance out of the box). Alternative strategy: ELK.js
 * (layered) via ./elkLayout.
 *
 * Coordinate contract: the ROOT topic sits at (0,0); all positions are
 * relative to it. d3-flextree assigns x = breadth (cross axis) and
 * y = depth (main axis) — verified by tests.
 */
import { hierarchy } from "d3-hierarchy";
import { flextree } from "d3-flextree";
import type { MindNode } from "./tree";
import type { MindDirection, MindLayoutStrategy } from "./types";

const H_GAP = 64; // between levels (along depth axis)
const V_GAP = 24; // between sibling rows (along breadth axis)
const SPACING = 4;
const CURVE_SAMPLES = 16;

export interface LaidOutTopic {
  topicId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LaidOutConnector {
  from: string;
  to: string;
  /** Bezier sampled into an Excalidraw arrow polyline. */
  points: Array<[number, number]>;
}

export interface MapLayout {
  topics: LaidOutTopic[];
  connectors: LaidOutConnector[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

export class LayoutError extends Error {}

type Pt = [number, number];

/** Node sizes in flextree's (breadth, depth) order for a direction. */
function nodeSizeFor(
  node: MindNode,
  horizontal: boolean,
): [number, number] {
  return horizontal
    ? [node.height + V_GAP, node.width + H_GAP]
    : [node.width + H_GAP, node.height + V_GAP];
}

/** Run flextree on a (sub)tree; returns positions with root at (0,0). */
function flextreePositions(
  rootData: MindNode,
  horizontal: boolean,
): Map<string, Pt> {
  const h = hierarchy<MindNode>(rootData, (d) =>
    d.collapsed ? [] : d.children,
  );
  const layout = flextree<MindNode>({
    nodeSize: (n) => nodeSizeFor(n.data, horizontal),
    spacing: SPACING,
  });
  layout(h);
  const out = new Map<string, Pt>();
  h.each((n) => {
    out.set(n.data.topicId, [n.x ?? 0, n.y ?? 0]);
  });
  return out;
}

/** Map flextree (breadth, depth) → final (x, y) for a direction. */
function mapPoint(breadth: number, depth: number, dir: MindDirection): Pt {
  switch (dir) {
    case "right":
      return [depth, breadth];
    case "left":
      return [-depth, breadth];
    case "top":
      return [breadth, depth];
    case "bottom":
      return [breadth, -depth];
    default:
      throw new LayoutError(`mapPoint: unsupported direction ${dir}`);
  }
}

function isHorizontal(dir: MindDirection): boolean {
  return dir === "right" || dir === "left";
}

/**
 * Layout one map. Bilateral splits the root's children into two halves and
 * mirrors the left one — both halves share the root at (0,0).
 */
export async function layoutMindMap(
  root: MindNode,
  direction: MindDirection,
  strategy: MindLayoutStrategy = "tree",
): Promise<MapLayout> {
  if (strategy === "elk") {
    const { elkLayout } = await import("./elkLayout");
    return elkLayout(root, direction);
  }

  const positions = new Map<string, Pt>();

  if (direction === "bilateral") {
    const half = Math.floor(root.children.length / 2);
    const leftChildren = root.children.slice(0, half);
    const rightChildren = root.children.slice(half);

    const laySide = (
      kids: MindNode[],
      side: "left" | "right",
    ): void => {
      if (kids.length === 0) return;
      const virtualRoot: MindNode = { ...root, children: kids };
      const raw = flextreePositions(virtualRoot, true); // horizontal
      for (const [id, [breadth, depth]] of raw) {
        const x = side === "right" ? depth : -depth;
        positions.set(id, [x, breadth]);
      }
    };
    laySide(rightChildren, "right");
    laySide(leftChildren, "left");
    positions.set(root.topicId, [0, 0]);
  } else {
    const raw = flextreePositions(root, isHorizontal(direction));
    for (const [id, [breadth, depth]] of raw) {
      positions.set(id, mapPoint(breadth, depth, direction));
    }
  }

  return assemble(root, positions, direction);
}

/** Build connectors + bounds from resolved positions. */
export function assemble(
  root: MindNode,
  positions: Map<string, Pt>,
  direction: MindDirection,
): MapLayout {
  const topics: LaidOutTopic[] = [];
  const byId = new Map<string, MindNode>();
  const walk = (n: MindNode) => {
    byId.set(n.topicId, n);
    const p = positions.get(n.topicId);
    if (p) {
      topics.push({
        topicId: n.topicId,
        x: p[0],
        y: p[1],
        width: n.width,
        height: n.height,
      });
    }
    if (!n.collapsed) n.children.forEach(walk);
  };
  walk(root);

  const posOf = (id: string): Pt => {
    const p = positions.get(id);
    if (!p) throw new LayoutError(`missing position for ${id}`);
    return p;
  };

  const connectors: LaidOutConnector[] = [];
  for (const node of byId.values()) {
    if (node.collapsed) continue;
    for (const child of node.children) {
      connectors.push({
        from: node.topicId,
        to: child.topicId,
        points: connectorPoints(
          node,
          child,
          posOf(node.topicId),
          posOf(child.topicId),
          direction,
        ),
      });
    }
  }

  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const t of topics) {
    minX = Math.min(minX, t.x);
    minY = Math.min(minY, t.y);
    maxX = Math.max(maxX, t.x + t.width);
    maxY = Math.max(maxY, t.y + t.height);
  }
  if (!topics.length) {
    minX = minY = 0;
    maxX = maxY = 0;
  }

  return {
    topics,
    connectors,
    bounds: { minX, minY, maxX, maxY },
  };
}

/** Cubic bezier between two topic edges, sampled to a polyline. */
export function connectorPoints(
  parent: MindNode,
  child: MindNode,
  parentPos: Pt,
  childPos: Pt,
  direction: MindDirection,
): Pt[] {
  const [px, py] = parentPos;
  const [cx, cy] = childPos;

  let p0: Pt;
  let p3: Pt;
  let c1: Pt;
  let c2: Pt;

  const horizontal =
    direction === "right" ||
    direction === "left" ||
    (direction === "bilateral" && cx + child.width / 2 >= px + parent.width / 2);

  if (horizontal) {
    const goingRight =
      direction === "left"
        ? false
        : direction === "right"
          ? true
          : cx >= px;
    if (goingRight) {
      p0 = [px + parent.width, py + parent.height / 2];
      p3 = [cx, cy + child.height / 2];
    } else {
      p0 = [px, py + parent.height / 2];
      p3 = [cx + child.width, cy + child.height / 2];
    }
    const dx = (p3[0] - p0[0]) * 0.5;
    c1 = [p0[0] + dx, p0[1]];
    c2 = [p3[0] - dx, p3[1]];
  } else {
    const goingDown = direction !== "bottom";
    if (goingDown) {
      p0 = [px + parent.width / 2, py + parent.height];
      p3 = [cx + child.width / 2, cy];
    } else {
      p0 = [px + parent.width / 2, py];
      p3 = [cx + child.width / 2, cy + child.height];
    }
    const dy = (p3[1] - p0[1]) * 0.5;
    c1 = [p0[0], p0[1] + dy];
    c2 = [p3[0], p3[1] - dy];
  }

  const pts: Pt[] = [];
  for (let i = 0; i <= CURVE_SAMPLES; i++) {
    const t = i / CURVE_SAMPLES;
    const u = 1 - t;
    const x =
      u * u * u * p0[0] +
      3 * u * u * t * c1[0] +
      3 * u * t * t * c2[0] +
      t * t * t * p3[0];
    const y =
      u * u * u * p0[1] +
      3 * u * u * t * c1[1] +
      3 * u * t * t * c2[1] +
      t * t * t * p3[1];
    pts.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
  }
  return pts;
}
