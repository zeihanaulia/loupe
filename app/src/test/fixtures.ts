/** Sample .excalidraw documents for tests (valid Excalidraw v2 shape). */
export function sampleDoc(
  opts: { rectId?: string; rectX?: number; bg?: string } = {},
): Record<string, unknown> {
  const { rectId = "rect1", rectX = 10, bg = "#ffec99" } = opts;
  return {
    type: "excalidraw",
    version: 2,
    source: "https://excalidraw.com",
    elements: [
      {
        id: rectId,
        type: "rectangle",
        x: rectX,
        y: 10,
        width: 100,
        height: 50,
        angle: 0,
        strokeColor: "#1e1e1e",
        backgroundColor: bg,
        fillStyle: "solid",
        strokeWidth: 2,
        strokeStyle: "solid",
        roughness: 1,
        opacity: 100,
        groupIds: [],
        frameId: null,
        roundness: { type: 3 },
        seed: 1,
        version: 1,
        versionNonce: 1,
        isDeleted: false,
        boundElements: null,
        updated: 1,
        link: null,
        locked: false,
      },
    ],
    appState: { viewBackgroundColor: "#ffffff", gridSize: null },
    files: {},
  };
}

export const sampleJson = (opts?: Parameters<typeof sampleDoc>[0]) =>
  JSON.stringify(sampleDoc(opts));
