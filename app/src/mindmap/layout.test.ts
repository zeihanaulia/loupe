import { describe, expect, it } from "vitest";
import { layoutMindMap, connectorPoints } from "./layout";
import { buildTree } from "./tree";
import { measureTopic } from "./measure";
import type { MindNode } from "./tree";
import type { TopicMeta } from "./types";
import { MINDMAP_META_VERSION } from "./types";

function meta(topicId: string, parentId: string | null, order = 0, depth = 0): TopicMeta {
  return {
    v: MINDMAP_META_VERSION,
    kind: "topic",
    mapId: "m1",
    topicId,
    parentId,
    order,
    depth,
    collapsed: false,
  };
}

function node(
  topicId: string,
  parentId: string | null,
  children: MindNode[],
  order = 0,
  depth = 0,
): MindNode {
  const size = measureTopic(topicId);
  return {
    topicId,
    elementId: `mmT_${topicId}`,
    text: topicId,
    width: size.width,
    height: size.height,
    depth,
    order,
    collapsed: false,
    parentId,
    children,
    meta: meta(topicId, parentId, order, depth),
  };
}

describe("mind map layout (d3-flextree)", () => {
  const tree = node("root", null, [
    node("a", "root", [node("a1", "a", [], 0, 1)], 0, 1),
    node("b", "root", [], 1, 1),
  ]);

  it("places the root at the origin", async () => {
    const layout = await layoutMindMap(tree, "right", "tree");
    const root = layout.topics.find((t) => t.topicId === "root")!;
    expect(root.x).toBe(0);
    expect(root.y).toBe(0);
  });

  it("right: children are to the right of the parent, stacked vertically", async () => {
    const layout = await layoutMindMap(tree, "right", "tree");
    const root = layout.topics.find((t) => t.topicId === "root")!;
    const a = layout.topics.find((t) => t.topicId === "a")!;
    const b = layout.topics.find((t) => t.topicId === "b")!;
    expect(a.x).toBeGreaterThan(root.x + root.width); // right of root
    expect(b.x).toBeGreaterThan(root.x + root.width);
    expect(Math.abs(a.y - b.y)).toBeGreaterThanOrEqual(a.height); // no overlap
    const a1 = layout.topics.find((t) => t.topicId === "a1")!;
    expect(a1.x).toBeGreaterThan(a.x + a.width); // deeper level further right
  });

  it("left: children are to the LEFT of the parent", async () => {
    const layout = await layoutMindMap(tree, "left", "tree");
    const root = layout.topics.find((t) => t.topicId === "root")!;
    const a = layout.topics.find((t) => t.topicId === "a")!;
    expect(a.x + a.width).toBeLessThan(root.x);
  });

  it("top / bottom: children below / above the parent", async () => {
    const top = await layoutMindMap(tree, "top", "tree");
    const aTop = top.topics.find((t) => t.topicId === "a")!;
    const rootTop = top.topics.find((t) => t.topicId === "root")!;
    expect(aTop.y).toBeGreaterThan(rootTop.y + rootTop.height);

    const bottom = await layoutMindMap(tree, "bottom", "tree");
    const aBottom = bottom.topics.find((t) => t.topicId === "a")!;
    const rootBottom = bottom.topics.find((t) => t.topicId === "root")!;
    expect(aBottom.y + aBottom.height).toBeLessThan(rootBottom.y);
  });

  it("bilateral: half the children go left, half right", async () => {
    const bilateralTree = node("root", null, [
      node("l1", "root", [], 0, 1),
      node("l2", "root", [], 1, 1),
      node("r1", "root", [], 2, 1),
      node("r2", "root", [], 3, 1),
    ]);
    const layout = await layoutMindMap(bilateralTree, "bilateral", "tree");
    const get = (id: string) => layout.topics.find((t) => t.topicId === id)!;
    expect(get("l1").x + get("l1").width).toBeLessThanOrEqual(0);
    expect(get("l2").x + get("l2").width).toBeLessThanOrEqual(0);
    expect(get("r1").x).toBeGreaterThanOrEqual(0);
    expect(get("r2").x).toBeGreaterThanOrEqual(0);
    expect(get("root").x).toBe(0);
  });

  it("collapsed subtrees are excluded from layout", async () => {
    const collapsed: MindNode = {
      ...node("root", null, [node("hidden", "root", [], 0, 1)]),
      collapsed: true,
    };
    const layout = await layoutMindMap(collapsed, "right", "tree");
    expect(layout.topics.map((t) => t.topicId)).toEqual(["root"]);
    expect(layout.connectors).toHaveLength(0);
  });

  it("sibling boxes never overlap in any direction", async () => {
    for (const dir of ["right", "left", "bilateral", "top", "bottom"] as const) {
      const layout = await layoutMindMap(tree, dir, "tree");
      for (let i = 0; i < layout.topics.length; i++) {
        for (let j = i + 1; j < layout.topics.length; j++) {
          const p = layout.topics[i];
          const q = layout.topics[j];
          const overlap =
            p.x < q.x + q.width &&
            q.x < p.x + p.width &&
            p.y < q.y + q.height &&
            q.y < p.y + p.height;
          expect(overlap, `${dir}: ${p.topicId} vs ${q.topicId}`).toBe(false);
        }
      }
    }
  });

  it("produces curved connectors with sampled points", async () => {
    const layout = await layoutMindMap(tree, "right", "tree");
    expect(layout.connectors).toHaveLength(3); // root→a, a→a1, root→b
    const edge = layout.connectors.find((c) => c.from === "root" && c.to === "a")!;
    expect(edge.points.length).toBeGreaterThanOrEqual(8);
    // starts at the parent's right edge region, ends at the child's left edge
    const rootPos = layout.topics.find((t) => t.topicId === "root")!;
    expect(edge.points[0][0]).toBeGreaterThanOrEqual(rootPos.x);
    const aPos = layout.topics.find((t) => t.topicId === "a")!;
    expect(edge.points[edge.points.length - 1][0]).toBeLessThanOrEqual(
      aPos.x + aPos.width,
    );
  });

  it("connectorPoints is a deterministic cubic bezier sample", () => {
    const p = connectorPoints(tree, tree.children[0], [0, 0], [200, 100], "right");
    expect(p).toHaveLength(17);
    expect(p[0]).toEqual([tree.width, tree.height / 2]);
    expect(p[16][0]).toBeCloseTo(200, 5);
  });
});

describe("ELK strategy", () => {
  it("lays out the same tree with distinct positions", async () => {
    const tree = node("root", null, [
      node("a", "root", [], 0, 1),
      node("b", "root", [], 1, 1),
    ]);
    const layout = await layoutMindMap(tree, "right", "elk");
    expect(layout.topics).toHaveLength(3);
    expect(layout.connectors).toHaveLength(2);
    const ids = new Set(layout.topics.map((t) => t.topicId));
    expect(ids).toEqual(new Set(["root", "a", "b"]));
    const a = layout.topics.find((t) => t.topicId === "a")!;
    const root = layout.topics.find((t) => t.topicId === "root")!;
    expect(a.x).toBeGreaterThan(root.x); // layered RIGHT puts children right
  }, 20_000);
});

describe("buildTree", () => {
  it("builds a sorted tree from raw topics", () => {
    const sizes = new Map();
    const tree = buildTree(
      "m1",
      [
        { meta: meta("root", null), elementId: "mmT_root", text: "r" },
        { meta: meta("b", "root", 1, 1), elementId: "mmT_b", text: "b" },
        { meta: meta("a", "root", 0, 1), elementId: "mmT_a", text: "a" },
      ],
      sizes,
    )!;
    expect(tree.root.topicId).toBe("root");
    expect(tree.root.children.map((c) => c.topicId)).toEqual(["a", "b"]);
  });

  it("rejects corrupt structures (missing parent, two roots, cycles)", () => {
    const sizes = new Map();
    expect(
      buildTree("m1", [{ meta: meta("orphan", "ghost"), elementId: "x", text: "" }], sizes),
    ).toBeNull();
    expect(
      buildTree(
        "m1",
        [
          { meta: meta("r1", null), elementId: "x", text: "" },
          { meta: meta("r2", null), elementId: "y", text: "" },
        ],
        sizes,
      ),
    ).toBeNull();
    expect(
      buildTree(
        "m1",
        [
          { meta: meta("a", "b"), elementId: "x", text: "" },
          { meta: meta("b", "a"), elementId: "y", text: "" },
        ],
        sizes,
      ),
    ).toBeNull();
  });
});
