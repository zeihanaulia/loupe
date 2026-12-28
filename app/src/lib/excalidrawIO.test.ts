import { describe, expect, it } from "vitest";
import { fileNameOf, loadScene, SceneParseError, serializeScene } from "./excalidrawIO";
import { sampleJson } from "../test/fixtures";

describe("loadScene", () => {
  it("loads a valid .excalidraw document via the official restore()", () => {
    const scene = loadScene(sampleJson());
    expect(scene.elements).toHaveLength(1);
    expect(scene.elements[0].type).toBe("rectangle");
    expect(scene.json).toContain('"type": "excalidraw"');
  });

  it("round-trips stably (save → load → same serialization)", () => {
    const first = loadScene(sampleJson());
    const second = loadScene(first.json);
    expect(second.json).toBe(first.json);
    expect(second.elements).toHaveLength(1);
    // Third pass proves no drift across repeated cycles (doc integrity).
    expect(loadScene(second.json).json).toBe(first.json);
  });

  it("rejects invalid JSON with SceneParseError", () => {
    expect(() => loadScene("{not json")).toThrow(SceneParseError);
  });

  it("rejects JSON that is not an excalidraw document", () => {
    expect(() => loadScene(JSON.stringify({ foo: 1 }))).toThrow(SceneParseError);
    expect(() =>
      loadScene(JSON.stringify({ type: "library", elements: [] })),
    ).toThrow(SceneParseError);
  });

  it("repairs documents missing optional fields instead of failing", () => {
    const minimal = JSON.stringify({
      type: "excalidraw",
      version: 2,
      elements: [
        { id: "a", type: "rectangle", x: 0, y: 0, width: 10, height: 10 },
      ],
    });
    const scene = loadScene(minimal);
    expect(scene.elements).toHaveLength(1);
    expect(scene.json).toContain("rectangle");
  });
});

describe("serializeScene", () => {
  it("produces the same output as loadScene's json (single save format)", () => {
    const scene = loadScene(sampleJson());
    const again = serializeScene(scene.elements, scene.appState, scene.files);
    expect(again).toBe(scene.json);
  });
});

describe("fileNameOf", () => {
  it("extracts the display name from a path", () => {
    expect(fileNameOf("/Users/x/docs/diagram.excalidraw")).toBe(
      "diagram.excalidraw",
    );
    expect(fileNameOf("C:\\Users\\x\\a.excalidraw")).toBe("a.excalidraw");
  });
});
