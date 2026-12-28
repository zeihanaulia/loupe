import { beforeEach, describe, expect, it } from "vitest";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import {
  addChild,
  addSibling,
  createMindMap,
  deleteBranch,
  exportOutline,
  getMapMeta,
  importOutline,
  recolorBranch,
  relayout,
  reparent,
  setDirection,
  setStrategy,
  setTopicDecorations,
  toggleCollapse,
  buildAll,
} from "./commands";
import { topicMeta, connectorMeta } from "./types";
import { markdownToOutline } from "./outline";
import { runtime, resetRuntime } from "./runtimeState";
import { useMindContext } from "../store/mindContext";

/** Minimal in-memory Excalidraw API double. */
function makeApi(initial: ExcalidrawElement[] = []) {
  let elements = initial;
  let selected: Record<string, boolean> = {};
  let lastCapture: unknown = "unset";
  const captures: unknown[] = [];

  const api = {
    getSceneElements: () => elements,
    getAppState: () => ({
      selectedElementIds: selected,
      zoom: { value: 1 },
      scrollX: 0,
      scrollY: 0,
      editingTextElement: null,
    }),
    updateScene: (data: {
      elements?: unknown;
      captureUpdate?: unknown;
      appState?: { selectedElementIds?: Record<string, boolean> };
    }) => {
      lastCapture = data.captureUpdate;
      captures.push(data.captureUpdate);
      if (data.elements) elements = data.elements as ExcalidrawElement[];
      if (data.appState?.selectedElementIds) {
        selected = { ...data.appState.selectedElementIds };
      }
    },
  } as unknown as ExcalidrawImperativeAPI;

  return {
    api,
    elements: () => elements,
    select: (ids: string[]) => {
      selected = Object.fromEntries(ids.map((id) => [id, true]));
      // mirror production: a real selection change syncs the mind context
      const first = ids[0];
      useMindContext
        .getState()
        .setActive(
          first && first.startsWith("mmT_") ? first.slice(4) : (first ?? null),
        );
    },
    lastCapture: () => lastCapture,
    captures: () => captures,
    topics: () =>
      elements
        .map((el) => ({ el, meta: topicMeta(el) }))
        .filter((t) => t.meta),
    connectors: () =>
      elements.map((el) => connectorMeta(el)).filter(Boolean),
  };
}

const rectIdOf = (topicId: string) => `mmT_${topicId}`;

beforeEach(() => {
  resetRuntime();
  useMindContext.getState().reset();
});

describe("mind map commands", () => {
  it("creates a mind map with a root topic and map metadata", async () => {
    const h = makeApi();
    const mapId = await createMindMap(h.api);
    expect(mapId).toBeTruthy();
    expect(h.topics()).toHaveLength(1);
    const root = h.topics()[0];
    expect(root.meta!.parentId).toBeNull();
    expect(root.meta!.depth).toBe(0);
    // root carries the map-level metadata
    const mapMeta = getMapMeta(h.elements(), mapId);
    expect(mapMeta.direction).toBe("right");
    expect(mapMeta.strategy).toBe("tree");
    // root selected, layout applied (root at origin of its own layout)
    expect(useMindContext.getState().activeTopicId).toBe(root.meta!.topicId);
    // the structural commit is one undoable step; the follow-up pointer
    // selection is a separate NEVER capture
    expect(h.captures()).toContain(CaptureUpdateAction.IMMEDIATELY);
    expect(runtime.positions.size).toBe(1);
  });

  it("adds children with Tab flow and lays them out to the right", async () => {
    const h = makeApi();
    const mapId = await createMindMap(h.api);
    const rootId = h.topics()[0].meta!.topicId;

    h.select([rectIdOf(rootId)]);
    const childId = await addChild(h.api, "Child One");
    expect(childId).toBeTruthy();
    expect(h.topics()).toHaveLength(2);
    expect(h.connectors()).toHaveLength(1);

    h.select([rectIdOf(childId!)]);
    const siblingId = await addSibling(h.api, "Sibling");
    expect(siblingId).toBeTruthy();
    expect(h.topics()).toHaveLength(3);

    const byId = new Map(h.topics().map((t) => [t.meta!.topicId, t]));
    expect(byId.get(childId!)!.meta!.parentId).toBe(rootId);
    expect(byId.get(siblingId!)!.meta!.parentId).toBe(rootId);

    // layout: children are right of the root, vertically separated
    const rootEl = h.elements().find((e) => e.id === rectIdOf(rootId))!;
    const childEl = h.elements().find((e) => e.id === rectIdOf(childId!))!;
    const sibEl = h.elements().find((e) => e.id === rectIdOf(siblingId!))!;
    expect(childEl.x).toBeGreaterThan(rootEl.x + rootEl.width);
    expect(Math.abs(childEl.y - sibEl.y)).toBeGreaterThanOrEqual(childEl.height);

    // connector carries connector metadata
    const conn = h.connectors()[0]!;
    expect(conn!.mapId).toBe(mapId);
    expect(conn!.kind).toBe("connector");

    // REGRESSION: connector points must live in SCENE space (root-relative
    // layout + origin), not near (0,0). The line must start at the root's
    // right edge and end at the child's left edge.
    const arrow = h.elements().find((e) => e.type === "arrow")!;
    expect(arrow.x).toBeGreaterThanOrEqual(rootEl.x + rootEl.width - 1);
    expect(arrow.x).toBeLessThanOrEqual(childEl.x + childEl.width);
    const absPoints = (arrow as unknown as {
      points: Array<[number, number]>;
    }).points.map(
      ([px, py]) => [px + (arrow as unknown as { x: number }).x, py + (arrow as unknown as { y: number }).y] as [number, number],
    );
    const first = absPoints[0];
    const last = absPoints[absPoints.length - 1];
    expect(Math.abs(first[1] - (rootEl.y + rootEl.height / 2))).toBeLessThan(1);
    expect(Math.abs(last[0] - childEl.x)).toBeLessThan(1);
  });

  it("Enter on the root adds a child instead of a sibling", async () => {
    const h = makeApi();
    await createMindMap(h.api);
    const rootId = h.topics()[0].meta!.topicId;
    h.select([rectIdOf(rootId)]);
    await addSibling(h.api);
    expect(h.topics()).toHaveLength(2);
    expect(h.topics()[1].meta!.parentId).toBe(rootId);
  });

  it("collapses a subtree into customData and restores it on expand", async () => {
    const h = makeApi();
    await createMindMap(h.api);
    const rootId = h.topics()[0].meta!.topicId;
    h.select([rectIdOf(rootId)]);
    const childId = (await addChild(h.api, "Child"))!;
    h.select([rectIdOf(childId)]);
    const grandId = (await addChild(h.api, "Grandchild"))!;
    expect(h.topics()).toHaveLength(3);

    // collapse the root
    h.select([rectIdOf(rootId)]);
    expect(await toggleCollapse(h.api)).toBe(true);
    expect(h.topics()).toHaveLength(1);
    const rootMeta = topicMeta(
      h.elements().find((e) => e.id === rectIdOf(rootId))!,
    )!;
    expect(rootMeta.collapsed).toBe(true);
    expect(rootMeta.collapsedSubtree!.nodes.map((n) => n.text)).toEqual([
      "Child",
      "Grandchild",
    ]);

    // expand restores the same topic ids and structure
    expect(await toggleCollapse(h.api)).toBe(true);
    expect(h.topics()).toHaveLength(3);
    const restored = new Map(h.topics().map((t) => [t.meta!.topicId, t]));
    expect(restored.has(childId)).toBe(true);
    expect(restored.has(grandId)).toBe(true);
    expect(restored.get(childId)!.meta!.parentId).toBe(rootId);
    expect(h.connectors()).toHaveLength(2);
  });

  it("deletes a whole branch but keeps the rest of the map", async () => {
    const h = makeApi();
    await createMindMap(h.api);
    const rootId = h.topics()[0].meta!.topicId;
    h.select([rectIdOf(rootId)]);
    const keepId = (await addChild(h.api, "Keep"))!;
    const killId = (await addChild(h.api, "Kill"))!;
    h.select([rectIdOf(killId)]);
    const killChild = (await addChild(h.api, "Kill child"))!;
    expect(h.topics()).toHaveLength(4);

    h.select([rectIdOf(killId)]); // select the branch head
    expect(await deleteBranch(h.api)).toBe(true);
    const ids = h.topics().map((t) => t.meta!.topicId);
    expect(ids).toContain(rootId);
    expect(ids).toContain(keepId);
    expect(ids).not.toContain(killId);
    expect(ids).not.toContain(killChild);
    expect(h.connectors()).toHaveLength(1); // only root→Keep remains
  });

  it("reparents a branch and re-depths the subtree", async () => {
    const h = makeApi();
    await createMindMap(h.api);
    const rootId = h.topics()[0].meta!.topicId;
    h.select([rectIdOf(rootId)]);
    const a = (await addChild(h.api, "A"))!;
    const b = (await addChild(h.api, "B"))!;
    h.select([rectIdOf(b)]);
    const bChild = (await addChild(h.api, "B child"))!;

    expect(await reparent(h.api, b, a)).toBe(true);
    const byId = new Map(h.topics().map((t) => [t.meta!.topicId, t]));
    expect(byId.get(b)!.meta!.parentId).toBe(a);
    expect(byId.get(b)!.meta!.depth).toBe(2);
    expect(byId.get(bChild)!.meta!.depth).toBe(3);

    // cycle guard
    expect(await reparent(h.api, a, bChild)).toBe(false);
    expect(await reparent(h.api, a, a)).toBe(false);
  });

  it("cycles layout direction and strategy through the root metadata", async () => {
    const h = makeApi();
    const mapId = await createMindMap(h.api);
    await setDirection(h.api, "top");
    expect(getMapMeta(h.elements(), mapId).direction).toBe("top");
    await setStrategy(h.api, "elk");
    expect(getMapMeta(h.elements(), mapId).strategy).toBe("elk");
    const rootEl = h.elements().find(
      (e) => topicMeta(e)?.parentId === null,
    )!;
    // after top-down layout the child sits below the root
    h.select([rectIdOf(topicMeta(rootEl)!.topicId)]);
    await addChild(h.api, "Below");
    const child = h.topics().find((t) => t.meta!.parentId !== null)!.el;
    expect(child.y).toBeGreaterThan(rootEl.y);
  }, 20_000);

  it("recolors a branch with an automatic palette and a custom color", async () => {
    const h = makeApi();
    await createMindMap(h.api);
    const rootId = h.topics()[0].meta!.topicId;
    h.select([rectIdOf(rootId)]);
    const childId = (await addChild(h.api, "Branch"))!;

    await recolorBranch(h.api, "#ff0000");
    const meta = topicMeta(h.elements().find((e) => e.id === rectIdOf(childId))!)!;
    expect(meta.branchColor).toBe("#ff0000");

    await recolorBranch(h.api); // back to automatic
    const auto = topicMeta(h.elements().find((e) => e.id === rectIdOf(childId))!)!;
    expect(auto.branchColor).not.toBe("#ff0000");
    expect(auto.branchColor).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it("sets icon (with visible label prefix), note, link and attachment", async () => {
    const h = makeApi();
    await createMindMap(h.api);
    const rootId = h.topics()[0].meta!.topicId;
    h.select([rectIdOf(rootId)]);

    await setTopicDecorations(h.api, { icon: "🔥" });
    let rect = h.elements().find((e) => e.id === rectIdOf(rootId))!;
    expect(topicMeta(rect)!.icon).toBe("🔥");
    const label = h.elements().find(
      (e) => e.type === "text" && (e as { containerId?: string }).containerId === rect.id,
    ) as { text: string };
    expect(label.text).toBe("🔥 Central Topic");

    await setTopicDecorations(h.api, {
      note: "my note",
      link: "https://example.com",
      attachment: { name: "spec.pdf", url: "https://example.com/s.pdf" },
    });
    rect = h.elements().find((e) => e.id === rectIdOf(rootId))!;
    const meta = topicMeta(rect)!;
    expect(meta.note).toBe("my note");
    expect(meta.attachment).toEqual({ name: "spec.pdf", url: "https://example.com/s.pdf" });
    expect((rect as { link?: string }).link).toBe("https://example.com");

    // clearing the icon strips the prefix from the label again
    await setTopicDecorations(h.api, { icon: null });
    const label2 = h.elements().find(
      (e) => e.type === "text" && (e as { containerId?: string }).containerId === rect.id,
    ) as { text: string };
    expect(label2.text).toBe("Central Topic");
  });

  it("exports markdown and imports it back as a branch", async () => {
    const h = makeApi();
    await createMindMap(h.api);
    const rootId = h.topics()[0].meta!.topicId;
    h.select([rectIdOf(rootId)]);
    await addChild(h.api, "Research");
    h.select([rectIdOf(rootId)]);
    await addChild(h.api, "Build");

    const md = exportOutline(h.api, "markdown")!;
    expect(md).toContain("# Central Topic");
    expect(md).toContain("## Research");
    expect(md).toContain("## Build");

    // import a fresh outline as a branch of the root
    h.select([rectIdOf(rootId)]);
    const outline = markdownToOutline("## Imported\n### Nested")!;
    await importOutline(h.api, outline, "branch");
    const texts = h
      .elements()
      .filter((e) => e.type === "text")
      .map((e) => (e as { text: string }).text);
    expect(texts).toContain("Imported");
    expect(texts).toContain("Nested");

    // export now contains the imported branch
    const md2 = exportOutline(h.api, "markdown")!;
    expect(md2).toContain("## Imported");
    expect(md2).toContain("### Nested");
  });

  it("imports a new map when nothing is selected", async () => {
    const h = makeApi();
    const outline = markdownToOutline("# Fresh\n## Child")!;
    const mapId = await importOutline(h.api, outline, "new");
    expect(mapId).toBeTruthy();
    expect(h.topics()).toHaveLength(2);
    expect(getMapMeta(h.elements(), mapId!).direction).toBe("right");
  });

  it("relayout is write-free for undo (NEVER) and moves nothing when stable", async () => {
    const h = makeApi();
    await createMindMap(h.api);
    const before = h.elements();
    await relayout(h.api); // default NEVER
    expect(h.lastCapture()).toBe(CaptureUpdateAction.NEVER);
    // same layout → identical positions
    const after = h.elements();
    const pos = (els: ExcalidrawElement[]) =>
      els
        .filter((e) => topicMeta(e))
        .map((e) => `${e.id}:${e.x},${e.y}`)
        .sort()
        .join("|");
    expect(pos(after)).toBe(pos(before));
  });

  it("buildAll finds every map and ignores plain shapes", async () => {
    const h = makeApi();
    await createMindMap(h.api);
    // plain rectangle without mind map metadata
    const plain = {
      id: "plain",
      type: "rectangle",
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      strokeColor: "#000",
      backgroundColor: "#fff",
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "solid",
      roughness: 1,
      opacity: 100,
      groupIds: [],
      frameId: null,
      roundness: null,
      seed: 1,
      version: 1,
      versionNonce: 1,
      isDeleted: false,
      boundElements: null,
      updated: 1,
      link: null,
      locked: false,
    } as unknown as ExcalidrawElement;
    h.api.updateScene({ elements: [...h.elements(), plain] });

    const { trees } = buildAll(h.elements());
    expect(trees.size).toBe(1);
    expect(h.topics()).toHaveLength(1);
  });
});
