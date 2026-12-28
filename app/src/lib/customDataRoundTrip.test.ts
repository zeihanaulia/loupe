import { describe, expect, it } from "vitest";
import { loadScene, serializeScene } from "./excalidrawIO";
import { sampleJson } from "../test/fixtures";

/**
 * Mind map metadata lives in element `customData`. This test proves the
 * versioned document model survives the official Excalidraw
 * serialize → restore round trip (requirement: validate customData
 * round-trip compatibility — never assume it).
 */
describe("customData round-trip (mind map metadata foundation)", () => {
  const withMeta = () => {
    const raw = JSON.parse(sampleJson()) as {
      elements: Array<Record<string, unknown>>;
    };
    raw.elements[0].customData = {
      mindmap: {
        version: 1,
        mapId: "map_1",
        kind: "topic",
        topicId: "t_root",
        parentId: null,
        depth: 0,
        collapsed: false,
        icon: "🎯",
        note: "remember the deadline",
        link: "https://example.com",
        attachment: { name: "spec.pdf", url: "https://example.com/spec.pdf" },
      },
    };
    return JSON.stringify(raw);
  };

  it("keeps mind map customData through loadScene (official restore)", () => {
    const scene = loadScene(withMeta());
    expect(scene.elements[0].customData).toBeDefined();
    const meta = (scene.elements[0].customData as Record<string, unknown>)
      .mindmap as Record<string, unknown>;
    expect(meta.version).toBe(1);
    expect(meta.topicId).toBe("t_root");
    expect(meta.icon).toBe("🎯");
    expect(meta.note).toBe("remember the deadline");
    expect(meta.collapsed).toBe(false);
  });

  it("keeps customData through serializeScene (official serializeAsJSON)", () => {
    const scene = loadScene(withMeta());
    const saved = serializeScene(scene.elements, scene.appState, scene.files);
    const reparsed = loadScene(saved);
    const meta = (reparsed.elements[0].customData as Record<string, unknown>)
      .mindmap as Record<string, unknown>;
    expect(meta.mapId).toBe("map_1");
    expect(meta.attachment).toEqual({
      name: "spec.pdf",
      url: "https://example.com/spec.pdf",
    });
    // full json is stable across a second cycle too
    expect(serializeScene(reparsed.elements, reparsed.appState, reparsed.files)).toBe(
      saved,
    );
  });

  it("mixed scene: mind map topics coexist with plain shapes", () => {
    const raw = JSON.parse(sampleJson()) as {
      elements: Array<Record<string, unknown>>;
    };
    // element 0: a mind map topic
    raw.elements[0].customData = {
      mindmap: { version: 1, kind: "topic", topicId: "t1" },
    };
    // element 1: a plain shape without any mind map metadata
    raw.elements.push({
      ...(raw.elements[0] as object),
      id: "plain_shape",
      customData: undefined,
    });
    const scene = loadScene(JSON.stringify(raw));
    expect(scene.elements).toHaveLength(2);
    expect(
      (scene.elements[0].customData as Record<string, unknown>)?.mindmap,
    ).toBeDefined();
    expect(scene.elements[1].customData).toBeUndefined();
  });
});
