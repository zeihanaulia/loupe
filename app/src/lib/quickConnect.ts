import { CaptureUpdateAction, convertToExcalidrawElements, viewportCoordsToSceneCoords } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

export type ConnectDirection = "top" | "right" | "bottom" | "left";
type Shape = ExcalidrawElement & { type: "rectangle" | "ellipse" | "diamond" | "image" };

/** Restrict the first implementation to geometry whose bounds we can compute. */
export function isConnectable(element: ExcalidrawElement): element is Shape {
  return ["rectangle", "ellipse", "diamond", "image"].includes(element.type) &&
    !element.isDeleted && !element.locked && element.angle === 0 &&
    element.width > 0 && element.height > 0;
}

function center(shape: Shape) {
  return { x: shape.x + shape.width / 2, y: shape.y + shape.height / 2 };
}

/** Intersection of a ray from the center with the shape boundary. */
function edge(shape: Shape, dx: number, dy: number) {
  const c = center(shape);
  const a = shape.width / 2;
  const b = shape.height / 2;
  const factor = shape.type === "ellipse"
    ? 1 / Math.hypot(dx / a, dy / b)
    : shape.type === "diamond"
    ? 1 / (Math.abs(dx) / a + Math.abs(dy) / b)
    : 1 / Math.max(Math.abs(dx) / a, Math.abs(dy) / b);
  return { x: c.x + dx * factor, y: c.y + dy * factor };
}

function commitConnection(api: ExcalidrawImperativeAPI, elements: readonly ExcalidrawElement[], sourceId: string, targetId: string): boolean {
  const source = elements.find((element) => element.id === sourceId);
  const target = elements.find((element) => element.id === targetId);
  if (!source || !target || source.id === target.id || !isConnectable(source) || !isConnectable(target)) return false;
  const from = center(source);
  const to = center(target);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.hypot(dx, dy) < 1) return false;
  const start = edge(source, dx, dy);
  const end = edge(target, -dx, -dy);
  // Overlapping shapes cannot have a meaningful outward connector.
  if ((end.x - start.x) * dx + (end.y - start.y) * dy <= 1) return false;
  const [arrow] = convertToExcalidrawElements([{
    type: "arrow", x: start.x, y: start.y,
    points: [[0, 0], [end.x - start.x, end.y - start.y]] as never,
  }]);
  const boundArrow = {
    ...arrow,
    startBinding: { elementId: source.id, focus: 0, gap: 1 },
    endBinding: { elementId: target.id, focus: 0, gap: 1 },
  };
  const withBinding = (element: ExcalidrawElement) => ({
    ...element,
    boundElements: [...(element.boundElements ?? []), { id: arrow.id, type: "arrow" as const }],
    version: element.version + 1,
    versionNonce: Math.floor(Math.random() * 2 ** 31),
    updated: Date.now(),
  });
  api.updateScene({
    elements: [...elements.map((element) => element.id === source.id || element.id === target.id ? withBinding(element) : element), boundArrow] as never,
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  return true;
}

export function connectShapes(api: ExcalidrawImperativeAPI, sourceId: string, targetId: string): boolean {
  return commitConnection(api, api.getSceneElementsIncludingDeleted(), sourceId, targetId);
}

export function createConnectedShape(
  api: ExcalidrawImperativeAPI,
  sourceId: string,
  direction: ConnectDirection,
  type: "rectangle" | "diamond" | "rounded-rectangle",
): boolean {
  const elements = api.getSceneElementsIncludingDeleted();
  const source = elements.find((element) => element.id === sourceId);
  if (!source || !isConnectable(source)) return false;
  const width = 120;
  const height = 80;
  const gap = 80;
  const x = direction === "right" ? source.x + source.width + gap
    : direction === "left" ? source.x - gap - width
    : source.x + (source.width - width) / 2;
  const y = direction === "bottom" ? source.y + source.height + gap
    : direction === "top" ? source.y - gap - height
    : source.y + (source.height - height) / 2;
  // Do not silently create a shape on top of existing content.
  if (elements.some((element) => !element.isDeleted &&
      x < element.x + element.width && x + width > element.x &&
      y < element.y + element.height && y + height > element.y)) return false;
  const [target] = convertToExcalidrawElements([type === "rounded-rectangle"
    ? { type: "rectangle", x, y, width, height, roundness: { type: 3 } }
    : { type, x, y, width, height }]);
  return commitConnection(api, [...elements, target], sourceId, target.id);
}

export function targetAtPoint(api: ExcalidrawImperativeAPI, sourceId: string, clientX: number, clientY: number): string | null {
  const point = viewportCoordsToSceneCoords({ clientX, clientY }, api.getAppState());
  return [...api.getSceneElements()].reverse().find((element) =>
    element.id !== sourceId && isConnectable(element) &&
    point.x >= element.x && point.x <= element.x + element.width &&
    point.y >= element.y && point.y <= element.y + element.height,
  )?.id ?? null;
}
