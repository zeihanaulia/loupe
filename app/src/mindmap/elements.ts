/**
 * Element factories + layout application.
 *
 * Encoding:
 *  - topic  → rectangle container (`mmT_<topicId>`) + bound text (`mmX_<topicId>`)
 *  - connector → arrow (`mmC_<mapId>_<from>_<to>`), points relative to x/y
 *    per the Excalidraw linear-element format.
 * Deterministic ids make structural operations idempotent.
 */
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  MINDMAP_META_VERSION,
  connectorMeta,
  topicMeta,
  type MapMeta,
  type TopicMeta,
} from "./types";
import { TOPIC_FONT_SIZE, TOPIC_LINE_HEIGHT, displayText } from "./measure";
import type { LaidOutConnector, MapLayout } from "./layout";
import type { BranchStyle } from "./colors";

let seedCounter = 1;
function nonce(): number {
  return Math.floor(Math.random() * 2 ** 31) || seedCounter++;
}

export const topicRectId = (topicId: string) => `mmT_${topicId}`;
export const topicTextId = (topicId: string) => `mmX_${topicId}`;
export const connectorId = (mapId: string, from: string, to: string) =>
  `mmC_${mapId}_${from}_${to}`;

type AnyEl = ExcalidrawElement & Record<string, unknown>;

interface TopicSpec {
  mapId: string;
  topicId: string;
  meta: TopicMeta;
  /** Root topics also carry the map-level metadata. */
  map?: MapMeta;
  text: string;
  style: BranchStyle;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Create a topic rectangle + its bound label. */
export function makeTopicElements(spec: TopicSpec): ExcalidrawElement[] {
  const rectId = topicRectId(spec.topicId);
  const textId = topicTextId(spec.topicId);
  const now = Date.now();
  const customData: Record<string, unknown> = {
    mindmap: spec.map ? { ...spec.meta, map: spec.map } : spec.meta,
  };

  const rect = {
    id: rectId,
    type: "rectangle",
    x: spec.x,
    y: spec.y,
    width: spec.width,
    height: spec.height,
    angle: 0,
    strokeColor: spec.style.stroke,
    backgroundColor: spec.style.fill,
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: { type: 3 },
    seed: nonce(),
    version: 1,
    versionNonce: nonce(),
    isDeleted: false,
    boundElements: [{ id: textId, type: "text" }],
    updated: now,
    link: null,
    locked: false,
    customData,
  } as unknown as ExcalidrawElement;

  const label = displayText(spec.text, spec.meta.icon);
  const textW = Math.max(20, spec.width - 32);
  const lines = Math.max(1, Math.ceil(label.length / Math.max(8, Math.floor(textW / 7.2))));
  const textH = Math.round(lines * TOPIC_LINE_HEIGHT);
  const text = {
    id: textId,
    type: "text",
    x: spec.x + (spec.width - textW) / 2,
    y: spec.y + (spec.height - textH) / 2,
    width: textW,
    height: textH,
    angle: 0,
    strokeColor: "#1e1e1e",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: nonce(),
    version: 1,
    versionNonce: nonce(),
    isDeleted: false,
    boundElements: null,
    updated: now,
    link: null,
    locked: false,
    text: label,
    fontSize: TOPIC_FONT_SIZE,
    fontFamily: 2, // Helvetica — closest system face to DESIGN-SYSTEM §3
    textAlign: "center",
    verticalAlign: "center",
    containerId: rectId,
    originalText: label,
    autoResize: true,
    lineHeight: 1.25,
  } as unknown as ExcalidrawElement;

  return [rect, text];
}

/** Create a curved connector arrow between two topics. */
export function makeConnectorElement(
  mapId: string,
  from: string,
  to: string,
  points: Array<[number, number]>,
  stroke: string,
): ExcalidrawElement {
  const now = Date.now();
  const [x0, y0] = points[0];
  const rel = points.map(
    ([x, y]) => [Math.round((x - x0) * 100) / 100, Math.round((y - y0) * 100) / 100] as [number, number],
  );
  let minX = 0,
    minY = 0,
    maxX = 0,
    maxY = 0;
  for (const [x, y] of rel) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return {
    id: connectorId(mapId, from, to),
    type: "arrow",
    x: x0,
    y: y0,
    width: maxX - minX,
    height: maxY - minY,
    angle: 0,
    strokeColor: stroke,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: nonce(),
    version: 1,
    versionNonce: nonce(),
    isDeleted: false,
    boundElements: null,
    updated: now,
    link: null,
    locked: false,
    points: rel,
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: null,
    elbowed: false,
    customData: {
      mindmap: {
        v: MINDMAP_META_VERSION,
        kind: "connector",
        mapId,
        from,
        to,
      },
    },
  } as unknown as ExcalidrawElement;
}

/**
 * Apply a layout to the scene: move topics (rect + bound text together),
 * add/update/remove connectors. Elements of other maps and plain
 * Excalidraw shapes are returned untouched (coexistence guarantee).
 */
export function applyLayoutToScene(
  elements: readonly ExcalidrawElement[],
  layout: MapLayout,
  mapId: string,
  origin: { x: number; y: number },
  strokeFor: (topicId: string) => string,
): ExcalidrawElement[] {
  const posById = new Map(layout.topics.map((t) => [t.topicId, t]));
  const connectorById = new Map(
    layout.connectors.map((c) => [connectorId(mapId, c.from, c.to), c]),
  );

  const out: ExcalidrawElement[] = [];
  const seenConnectors = new Set<string>();

  for (const el of elements) {
    const tMeta = topicMeta(el);

    if (tMeta && tMeta.mapId === mapId) {
      const topicId = tMeta.topicId;
      const target = posById.get(topicId);
      if (!target) continue; // topic removed by layout (should not happen)
      const nx = origin.x + target.x;
      const ny = origin.y + target.y;
      const dx = nx - el.x;
      const dy = ny - el.y;
      if (dx !== 0 || dy !== 0) {
        out.push({
          ...el,
          x: nx,
          y: ny,
          width: target.width,
          height: target.height,
          updated: Date.now(),
        } as ExcalidrawElement);
      } else if (el.width !== target.width || el.height !== target.height) {
        out.push({
          ...el,
          width: target.width,
          height: target.height,
        } as ExcalidrawElement);
      } else {
        out.push(el);
      }
      continue;
    }

    const cMeta = connectorMeta(el);
    if (cMeta && cMeta.mapId === mapId) {
      const id = connectorId(mapId, cMeta.from, cMeta.to);
      const target = connectorById.get(id);
      if (!target) continue; // stale edge — drop it
      seenConnectors.add(id);
      // layout coordinates are root-relative → move into scene space
      const absolute = {
        ...target,
        points: target.points.map(
          ([x, y]) => [x + origin.x, y + origin.y] as [number, number],
        ),
      };
      out.push(updateConnector(el as AnyEl, absolute, strokeFor(target.to)));
      continue;
    }

    // bound texts are repositioned in the second pass below, once every
    // container's target position is known
    out.push(el);
  }

  // Second pass for bound texts (needs container deltas computed above).
  const rectById = new Map<string, { x: number; y: number; w: number; h: number }>();
  for (const el of elements) {
    const tMeta = topicMeta(el);
    if (tMeta && tMeta.mapId === mapId && posById.has(tMeta.topicId)) {
      rectById.set(tMeta.topicId, {
        x: el.x,
        y: el.y,
        w: el.width,
        h: el.height,
      });
    }
  }

  const finalOut: ExcalidrawElement[] = [];
  for (const el of out) {
    if (el.type === "text" && (el as { containerId?: string | null }).containerId) {
      const containerId = (el as { containerId: string }).containerId;
      if (containerId.startsWith("mmT_")) {
        const topicId = containerId.slice("mmT_".length);
        const target = posById.get(topicId);
        const prev = rectById.get(topicId);
        if (target && prev) {
          const nx = origin.x + target.x;
          const ny = origin.y + target.y;
          const textW = Math.max(20, target.width - 32);
          const label = (el as unknown as { text: string }).text;
          const lines = Math.max(
            1,
            Math.ceil(label.length / Math.max(8, Math.floor(textW / 7.2))),
          );
          const textH = Math.round(lines * 16);
          finalOut.push({
            ...el,
            x: nx + (target.width - textW) / 2,
            y: ny + (target.height - textH) / 2,
            width: textW,
            height: textH,
          } as ExcalidrawElement);
          continue;
        }
      }
    }
    finalOut.push(el);
  }

  // Append connectors that do not exist yet (new edges). Layout points are
  // root-relative — offset by the origin like topics, otherwise the line is
  // drawn near (0,0) instead of between the boxes.
  for (const c of layout.connectors) {
    const id = connectorId(mapId, c.from, c.to);
    if (seenConnectors.has(id)) continue;
    const absolute = c.points.map(
      ([x, y]) => [x + origin.x, y + origin.y] as [number, number],
    );
    finalOut.push(
      makeConnectorElement(mapId, c.from, c.to, absolute, strokeFor(c.to)),
    );
  }

  return finalOut;
}

function updateConnector(
  el: AnyEl,
  target: LaidOutConnector,
  stroke: string,
): ExcalidrawElement {
  const [x0, y0] = target.points[0];
  const rel = target.points.map(
    ([x, y]) =>
      [Math.round((x - x0) * 100) / 100, Math.round((y - y0) * 100) / 100] as [number, number],
  );
  let minX = 0,
    minY = 0,
    maxX = 0,
    maxY = 0;
  for (const [x, y] of rel) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return {
    ...el,
    x: x0,
    y: y0,
    width: maxX - minX,
    height: maxY - minY,
    points: rel,
    strokeColor: stroke,
    updated: Date.now(),
  } as ExcalidrawElement;
}

/** Read a topic label stripped of its icon prefix (icon lives in meta). */
export function stripIconPrefix(text: string, icon?: string): string {
  if (!icon) return text;
  const prefix = `${icon} `;
  return text.startsWith(prefix) ? text.slice(prefix.length) : text;
}

