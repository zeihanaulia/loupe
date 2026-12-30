import { describe, expect, it } from "vitest";
import { getDocumentFormat, getDocumentFormatForPath, supportedDocumentFormats } from "./documentFormats";
import { sampleJson } from "../test/fixtures";

describe("document format registry", () => {
  it("loads, edits, serializes and reopens an Excalidraw scene through its adapter", () => {
    const adapter = getDocumentFormat("excalidraw");
    const scene = adapter.load(sampleJson());
    const edited = scene.elements.map((element, index) =>
      index === 0 ? { ...element, x: 234 } : element,
    );
    const saved = adapter.serialize({ ...scene, elements: edited });
    const reopened = adapter.load(saved);
    expect(reopened.elements[0].x).toBe(234);
    expect(JSON.parse(saved).type).toBe("excalidraw");
  });

  it("rejects unsupported formats and unsupported Excalidraw versions", () => {
    expect(() => getDocumentFormat("future-engine")).toThrow(/unsupported/i);
    expect(() => getDocumentFormat("excalidraw").load(
      JSON.stringify({ type: "excalidraw", version: 99, elements: [] }),
    )).toThrow(/unsupported/i);
    expect(() => getDocumentFormatForPath("/docs/diagram.txt")).toThrow(/unsupported/i);
    expect(supportedDocumentFormats.map((format) => format.id)).toEqual(["excalidraw", "mermaid"]);
  });

  it("round-trips native Mermaid source without JSON conversion", () => {
    const adapter = getDocumentFormat("mermaid");
    const source = "graph TD\n  A[Client] --> B[Gateway]\n";
    const loaded = adapter.load(source);
    const saved = adapter.serialize({ ...loaded, json: `${source}  C[API]\n` });
    expect(saved).toBe("graph TD\n  A[Client] --> B[Gateway]\n  C[API]\n");
    expect(adapter.load(saved).json).toBe(saved);
    expect(getDocumentFormatForPath("/docs/flow.mmd").id).toBe("mermaid");
    expect(getDocumentFormatForPath("/docs/flow.MERMAID").id).toBe("mermaid");
  });
});
