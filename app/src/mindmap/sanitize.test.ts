import { describe, expect, it } from "vitest";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { healPastedClones } from "./sanitize";
import { makeTopicElements } from "./elements";
import { topicMeta, connectorMeta, MINDMAP_META_VERSION } from "./types";
import type { TopicMeta } from "./types";

function topic(
  topicId: string,
  parentId: string | null,
  opts: { freshId?: string } = {},
): ExcalidrawElement[] {
  const meta: TopicMeta = {
    v: MINDMAP_META_VERSION,
    kind: "topic",
    mapId: "m1",
    topicId,
    parentId,
    order: 0,
    depth: parentId ? 1 : 0,
    collapsed: false,
    branchColor: "#4c6ef5",
    branchFill: "#edf2ff",
  };
  const els = makeTopicElements({
    mapId: "m1",
    topicId,
    meta,
    text: `Text ${topicId}`,
    style: { stroke: "#4c6ef5", fill: "#edf2ff" },
    x: 0,
    y: 0,
    width: 160,
    height: 48,
  });
  if (opts.freshId) {
    // simulate Excalidraw regenerating element ids on paste
    return els.map((el) => {
      if (el.type === "rectangle") {
        const text = els.find((e) => e.type === "text")!;
        void text;
        return { ...el, id: opts.freshId! } as ExcalidrawElement;
      }
      return { ...el, id: `${opts.freshId}_text`, containerId: opts.freshId! } as ExcalidrawElement;
    });
  }
  return els;
}

describe("healPastedClones (copy/paste of branches)", () => {
  it("leaves a healthy scene untouched", () => {
    const scene = [...topic("root", null), ...topic("child", "root")];
    const result = healPastedClones(scene);
    expect(result.changed).toBe(false);
    expect(result.elements).toBe(scene);
  });

  it("remaps a pasted clone to fresh topic ids and re-links its parent", () => {
    const original = [...topic("root", null), ...topic("child", "root")];
    // paste: Excalidraw regenerates element ids, customData copied verbatim
    const pasted = [
      ...topic("root", null, { freshId: "paste1" }),
      ...topic("child", "root", { freshId: "paste2" }),
    ];
    const result = healPastedClones([...original, ...pasted]);
    expect(result.changed).toBe(true);

    const topics = result.elements
      .map((el) => topicMeta(el))
      .filter((m): m is TopicMeta => Boolean(m));
    expect(topics).toHaveLength(4);

    // unique topic ids
    const ids = topics.map((t) => t.topicId);
    expect(new Set(ids).size).toBe(4);

    // the pasted child now points at the PASTED root, not the original
    const originalRoot = topics.find(
      (t) => t.topicId === "root" && t.parentId === null,
    )!;
    const pastedChild = topics.find((t) => t.order === 0 && t.parentId !== "root" && t.parentId !== null) ??
      topics.find((t) => t.parentId && t.parentId !== "root")!;
    expect(pastedChild.parentId).not.toBe("root");
    expect(pastedChild.parentId).toBe(
      topics.find((t) => t.parentId === null && t.topicId !== "root")!.topicId,
    );
    void originalRoot;

    // every rect id is canonical mmT_<topicId>
    for (const el of result.elements) {
      const meta = topicMeta(el);
      if (meta && el.type === "rectangle") {
        expect(el.id).toBe(`mmT_${meta.topicId}`);
      }
      if (meta && el.type === "text") {
        // bound text of clones was re-pointed at the renamed container
        const container = result.elements.find(
          (e) => e.id === (el as { containerId?: string }).containerId,
        );
        expect(container).toBeDefined();
        expect(topicMeta(container!)?.topicId).toBe(meta.topicId);
      }
    }
  });

  it("drops duplicate connectors after a paste", () => {
    const root = topic("root", null);
    const connector: ExcalidrawElement = {
      id: "mmC_m1_root_child",
      type: "arrow",
      x: 0,
      y: 0,
      width: 100,
      height: 0,
      angle: 0,
      strokeColor: "#4c6ef5",
      backgroundColor: "transparent",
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
      points: [[0, 0], [100, 0]],
      lastCommittedPoint: null,
      startBinding: null,
      endBinding: null,
      startArrowhead: null,
      endArrowhead: null,
      customData: {
        mindmap: {
          v: MINDMAP_META_VERSION,
          kind: "connector",
          mapId: "m1",
          from: "root",
          to: "child",
        },
      },
    } as unknown as ExcalidrawElement;

    // original connector + a pasted copy with a regenerated element id
    const pastedConnector = {
      ...connector,
      id: "randomPasteId",
    } as ExcalidrawElement;

    const result = healPastedClones([
      ...root,
      ...topic("child", "root"),
      connector,
      pastedConnector,
    ]);
    const connectors = result.elements
      .map((el) => connectorMeta(el))
      .filter(Boolean);
    expect(connectors).toHaveLength(1);
    const ids = result.elements
      .filter((el) => connectorMeta(el))
      .map((el) => el.id);
    expect(ids).toEqual(["mmC_m1_root_child"]);
  });
});
