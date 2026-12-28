/**
 * Alternative mind map layout strategy: ELK.js (layered algorithm).
 * Loaded dynamically so the default tree strategy never pays for it.
 */
import ELK from "elkjs/lib/elk.bundled.js";
import type { MindNode } from "./tree";
import type { MindDirection } from "./types";
import { assemble, type MapLayout } from "./layout";

const ELK_DIRECTION: Record<
  Exclude<MindDirection, "bilateral">,
  "RIGHT" | "LEFT" | "DOWN" | "UP"
> = {
  right: "RIGHT",
  left: "LEFT",
  top: "DOWN",
  bottom: "UP",
};

interface ElkNode {
  id: string;
  width: number;
  height: number;
  x?: number;
  y?: number;
  children?: ElkNode[];
  edges?: ElkEdge[];
}
interface ElkEdge {
  id: string;
  sources: string[];
  targets: string[];
}

/** Visible nodes only (collapsed children are not in the tree walk). */
function collectElkNodes(
  node: MindNode,
  out: ElkNode[],
  edges: ElkEdge[],
): void {
  out.push({ id: node.topicId, width: node.width, height: node.height });
  if (node.collapsed) return;
  for (const child of node.children) {
    edges.push({
      id: `${node.topicId}->${child.topicId}`,
      sources: [node.topicId],
      targets: [child.topicId],
    });
    collectElkNodes(child, out, edges);
  }
}

async function layoutSide(
  root: MindNode,
  direction: Exclude<MindDirection, "bilateral">,
  mirror: boolean,
): Promise<Map<string, [number, number]>> {
  const children: ElkNode[] = [];
  const edges: ElkEdge[] = [];
  collectElkNodes(root, children, edges);

  const graph = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": ELK_DIRECTION[direction],
      "elk.spacing.nodeNode": "24",
      "elk.layered.spacing.nodeNodeBetweenLayers": "64",
      "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF",
    },
    children: children.slice(1), // ELK root = our root topic (first pushed)
    edges,
  };
  // ELK root node must exist as a child too — rebuild with all nodes:
  graph.children = children;

  const elk = new ELK();
  const result = (await elk.layout(graph)) as unknown as ElkNode & {
    children?: ElkNode[];
  };

  const rootElk = result.children?.find((c) => c.id === root.topicId);
  if (!rootElk || rootElk.x === undefined || rootElk.y === undefined) {
    throw new Error("ELK layout failed: root node missing");
  }
  const rx = rootElk.x;
  const ry = rootElk.y;

  const out = new Map<string, [number, number]>();
  for (const n of result.children ?? []) {
    if (n.x === undefined || n.y === undefined) continue;
    let x = n.x - rx;
    const y = n.y - ry;
    if (mirror) x = -(x + n.width); // mirror boxes across the root's left edge
    out.set(n.id, [x, y]);
  }
  out.set(root.topicId, [0, 0]);
  return out;
}

export async function elkLayout(
  root: MindNode,
  direction: MindDirection,
): Promise<MapLayout> {
  if (direction === "bilateral") {
    const half = Math.floor(root.children.length / 2);
    const leftChildren = root.children.slice(0, half);
    const rightChildren = root.children.slice(half);
    const positions = new Map<string, [number, number]>();
    if (rightChildren.length) {
      const right = await layoutSide(
        { ...root, children: rightChildren },
        "right",
        false,
      );
      for (const [k, v] of right) positions.set(k, v);
    }
    if (leftChildren.length) {
      const left = await layoutSide(
        { ...root, children: leftChildren },
        "left",
        false,
      );
      for (const [k, v] of left) {
        // laySide already used direction LEFT (negative x) — keep as-is
        positions.set(k, v);
      }
    }
    positions.set(root.topicId, [0, 0]);
    return assemble(root, positions, direction);
  }

  const positions = await layoutSide(root, direction, false);
  return assemble(root, positions, direction);
}
