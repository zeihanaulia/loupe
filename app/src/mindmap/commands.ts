/**
 * Mind map structural commands.
 *
 * Every command performs ONE read-modify-write through the Excalidraw
 * imperative API with `CaptureUpdateAction.IMMEDIATELY`, so Excalidraw's
 * native undo/redo covers all structural operations.
 */
import { CaptureUpdateAction } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI, SceneData } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  MINDMAP_META_VERSION,
  connectorMeta,
  topicMeta,
  type CollapsedNode,
  type CollapsedSubtree,
  type MapMeta,
  type MindDirection,
  type MindLayoutStrategy,
  type TopicMeta,
} from "./types";
import { collectTopics, buildTree, type BuiltTree, type MindNode } from "./tree";
import { measureTopic, displayText } from "./measure";
import {
  applyLayoutToScene,
  makeConnectorElement,
  makeTopicElements,
  stripIconPrefix,
  topicRectId,
  topicTextId,
} from "./elements";
import { layoutMindMap, type MapLayout } from "./layout";
import { autoStyle, ROOT_STYLE, styleForCustomStroke, type BranchStyle } from "./colors";
import {
  outlineToMarkdown,
  outlineToOpml,
  treeToOutline,
  type OutlineNode,
} from "./outline";
import { rememberLayout, runtime } from "./runtimeState";
import { useMindContext } from "../store/mindContext";

type UpdateMode = SceneData["captureUpdate"];

const IMMEDIATE = CaptureUpdateAction.IMMEDIATELY;
const LAZY = CaptureUpdateAction.NEVER;

type AnyEl = ExcalidrawElement & Record<string, unknown>;

let idCounter = 0;
function uid(prefix: string): string {
  idCounter += 1;
  return `${prefix}${Date.now().toString(36)}${idCounter.toString(36)}`;
}

function scene(api: ExcalidrawImperativeAPI): ExcalidrawElement[] {
  return api.getSceneElements() as ExcalidrawElement[];
}

/* ---------------- reading ---------------- */

export interface BuiltMaps {
  trees: Map<string, BuiltTree>;
}

/** Build layout trees for every mind map present in the scene. */
export function buildAll(elements: readonly ExcalidrawElement[]): BuiltMaps {
  const perMap = collectTopics(elements);
  const trees = new Map<string, BuiltTree>();
  const rectById = new Map<string, AnyEl>();
  for (const el of elements) rectById.set(el.id, el as AnyEl);

  for (const [mapId, raws] of perMap) {
    const normalized = raws.map((r) => ({
      meta: r.meta,
      elementId: r.elementId,
      text: stripIconPrefix(r.text, r.meta.icon),
    }));
    const sizes = new Map(
      normalized.map((r) => [
        r.elementId,
        measureTopic(r.text, r.meta.icon),
      ]),
    );
    const tree = buildTree(mapId, normalized, sizes);
    if (tree) trees.set(mapId, tree);
  }
  return { trees };
}

const DEFAULT_MAP_META: MapMeta = {
  v: MINDMAP_META_VERSION,
  direction: "right",
  strategy: "tree",
};

/** Map-level metadata lives on the root topic's customData.mindmap.map. */
export function getMapMeta(
  elements: readonly ExcalidrawElement[],
  mapId: string,
): MapMeta {
  for (const el of elements) {
    const meta = topicMeta(el);
    if (meta && meta.mapId === mapId && meta.parentId === null) {
      const mm = (el as AnyEl).customData?.mindmap as
        | Record<string, unknown>
        | undefined;
      const map = mm?.map as MapMeta | undefined;
      if (map && map.v === MINDMAP_META_VERSION) return map;
    }
  }
  return { ...DEFAULT_MAP_META };
}

/** Topic id of the current selection (text selection resolves to container). */
export function selectedTopicId(api: ExcalidrawImperativeAPI): string | null {
  return selectedTopicIds(api)[0] ?? null;
}

export function selectedTopicIds(api: ExcalidrawImperativeAPI): string[] {
  const elements = scene(api);
  const byId = new Map(elements.map((e) => [e.id, e]));
  const ids: string[] = [];
  const selected = api.getAppState().selectedElementIds as Record<string, boolean>;
  for (const id of Object.keys(selected)) {
    let el = byId.get(id);
    if (!el) continue;
    if (el.type === "text" && (el as { containerId?: string | null }).containerId) {
      el = byId.get((el as { containerId: string }).containerId) ?? el;
    }
    const meta = topicMeta(el);
    if (meta && !ids.includes(meta.topicId)) ids.push(meta.topicId);
  }
  return ids;
}

function mapIdOfSelection(api: ExcalidrawImperativeAPI): string | null {
  const elements = scene(api);
  const tid = currentTopicId(api);
  if (!tid) {
    // fall back to the only map in the scene
    const { trees } = buildAll(elements);
    const first = trees.keys().next();
    return first.done ? null : first.value;
  }
  for (const el of elements) {
    const meta = topicMeta(el);
    if (meta && meta.topicId === tid) return meta.mapId;
  }
  return null;
}

/* ---------------- layout core ---------------- */

async function commitWithLayout(
  api: ExcalidrawImperativeAPI,
  elements: ExcalidrawElement[],
  mode: UpdateMode,
  selection?: string[],
): Promise<void> {
  const { trees } = buildAll(elements);
  let next = elements;
  const remembered: Array<{ layout: MapLayout; origin: { x: number; y: number } }> = [];

  for (const [mapId, tree] of trees) {
    const meta = getMapMeta(next, mapId);
    const layout = await layoutMindMap(tree.root, meta.direction, meta.strategy);
    const originEl = next.find((e) => e.id === topicRectId(tree.root.topicId));
    const origin = originEl ? { x: originEl.x, y: originEl.y } : { x: 0, y: 0 };
    next = applyLayoutToScene(next, layout, mapId, origin, (topicId) => {
      const node = tree.byId.get(topicId);
      return node?.branchColor ?? ROOT_STYLE.stroke;
    });
    remembered.push({ layout, origin });
  }
  rememberLayout(remembered);
  runtime.signature = computeSignature(next);

  api.updateScene({
    // see note in index.ts — plain elements are accepted at runtime
    elements: next as never,
    captureUpdate: mode,
  });
  // Focus the affected topic in Loupe's own context — never through
  // Excalidraw's selection: driving selectedElementIds (via updateScene or
  // synthetic pointer events) opens its main menu (bisected empirically).
  if (selection && selection.length > 0) {
    const first = selection[0];
    useMindContext
      .getState()
      .setActive(first.startsWith("mmT_") ? first.slice(4) : first);
  }
}

/** The topic Loupe's mind-map actions operate on. */
export function currentTopicId(api: ExcalidrawImperativeAPI): string | null {
  return useMindContext.getState().activeTopicId ?? selectedTopicId(api);
}

/** Adopt Excalidraw's selection into the mind context when it changes. */
export function syncMindContext(api: ExcalidrawImperativeAPI): void {
  useMindContext.getState().syncFromSelection(selectedTopicIds(api));
}

/** Hit-test a viewport point (right-click) against topic rectangles. */
export function topicAtPoint(
  api: ExcalidrawImperativeAPI,
  clientX: number,
  clientY: number,
): string | null {
  if (typeof document === "undefined") return null;
  const canvas =
    document.querySelector<HTMLCanvasElement>(".excalidraw canvas.interactive") ??
    document.querySelector<HTMLCanvasElement>(".excalidraw canvas");
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const state = api.getAppState() as {
    scrollX: number;
    scrollY: number;
    zoom: { value: number };
  };
  const zoom = state.zoom?.value ?? 1;
  const sx = (clientX - rect.left) / zoom - state.scrollX;
  const sy = (clientY - rect.top) / zoom - state.scrollY;
  for (const el of scene(api)) {
    const meta = topicMeta(el);
    if (!meta || el.type !== "rectangle") continue;
    if (
      sx >= el.x - 4 &&
      sx <= el.x + el.width + 4 &&
      sy >= el.y - 4 &&
      sy <= el.y + el.height + 4
    ) {
      return meta.topicId;
    }
  }
  return null;
}

/** Signature of topic sizes + labels — changes when the user edits text. */
export function computeSignature(elements: readonly ExcalidrawElement[]): string {
  const parts: string[] = [];
  for (const el of elements) {
    const any = el as AnyEl;
    const meta = any.customData?.mindmap as { kind?: string } | undefined;
    if (meta?.kind === "topic" && el.type === "rectangle") {
      parts.push(`r${el.id}:${Math.round(el.width)}x${Math.round(el.height)}`);
    } else if (el.type === "text" && any.containerId) {
      parts.push(`t${el.id}:${(el as unknown as { text: string }).text}`);
    }
  }
  parts.sort();
  return parts.join("|");
}

/** Rebuild positions for every map (auto-layout). */
export async function relayout(
  api: ExcalidrawImperativeAPI,
  mode: UpdateMode = LAZY,
): Promise<void> {
  await commitWithLayout(api, scene(api), mode);
}

/* ---------------- creation ---------------- */

function viewportCenter(api: ExcalidrawImperativeAPI): { x: number; y: number } {
  const appState = api.getAppState();
  const zoom = (appState.zoom as { value?: number }).value ?? 1;
  const w = typeof window !== "undefined" ? window.innerWidth : 1200;
  const h = typeof window !== "undefined" ? window.innerHeight : 800;
  return {
    x: Math.round(w * 0.35) / zoom - appState.scrollX,
    y: Math.round(h * 0.3) / zoom - appState.scrollY,
  };
}

/** Create a brand-new mind map centered in the viewport. */
export async function createMindMap(
  api: ExcalidrawImperativeAPI,
  at?: { x: number; y: number },
): Promise<string> {
  const mapId = uid("map");
  const topicId = uid("t");
  const style = ROOT_STYLE;
  const text = "Central Topic";
  const size = measureTopic(text);
  const origin = at ?? viewportCenter(api);

  const meta: TopicMeta = {
    v: MINDMAP_META_VERSION,
    kind: "topic",
    mapId,
    topicId,
    parentId: null,
    order: 0,
    depth: 0,
    collapsed: false,
  };
  const mapMeta: MapMeta = { ...DEFAULT_MAP_META };
  const elements = makeTopicElements({
    mapId,
    topicId,
    meta,
    map: mapMeta,
    text,
    style,
    x: origin.x,
    y: origin.y,
    width: size.width,
    height: size.height,
  });

  await commitWithLayout(api, [...scene(api), ...elements], IMMEDIATE, [topicId]);
  return mapId;
}

function findNode(
  api: ExcalidrawImperativeAPI,
  topicId: string,
): { tree: BuiltTree; node: MindNode; elements: ExcalidrawElement[] } | null {
  const elements = scene(api);
  const { trees } = buildAll(elements);
  for (const tree of trees.values()) {
    const node = tree.byId.get(topicId);
    if (node) return { tree, node, elements };
  }
  return null;
}

/** Tab — add a child topic under the selected topic. */
export async function addChild(
  api: ExcalidrawImperativeAPI,
  text = "Topic",
): Promise<string | null> {
  const tid = currentTopicId(api);
  if (!tid) return null;
  const found = findNode(api, tid);
  if (!found) return null;
  const { tree, node, elements } = found;

  let working = elements;
  if (node.collapsed) {
    working = await expandIn(working, node); // adding into a collapsed branch expands it first
  }

  const mapId = tree.mapId;
  const parentId = node.topicId;
  const siblings = node.children.length;
  const style = node.parentId === null
    ? autoStyle(siblings) // root: palette by child index
    : effectiveStyle(tree, node);

  const topicId = uid("t");
  const meta: TopicMeta = {
    v: MINDMAP_META_VERSION,
    kind: "topic",
    mapId,
    topicId,
    parentId,
    order: siblings,
    depth: node.depth + 1,
    collapsed: false,
    branchColor: style.stroke,
    branchFill: style.fill,
  };
  const size = measureTopic(text);
  const created = makeTopicElements({
    mapId,
    topicId,
    meta,
    text,
    style,
    x: 0,
    y: 0,
    width: size.width,
    height: size.height,
  });
  await commitWithLayout(api, [...working, ...created], IMMEDIATE, [topicId]);
  return topicId;
}

/** Enter — add a sibling after the selected topic. */
export async function addSibling(
  api: ExcalidrawImperativeAPI,
  text = "Topic",
): Promise<string | null> {
  const tid = currentTopicId(api);
  if (!tid) return null;
  const found = findNode(api, tid);
  if (!found) return null;
  const { tree, node, elements } = found;
  if (node.parentId === null) return addChild(api, text); // root's "sibling" = child

  const parent = tree.byId.get(node.parentId);
  if (!parent) return null;

  // shift later siblings up by one
  const shifted = elements.map((el) => {
    const meta = topicMeta(el);
    if (
      meta &&
      meta.mapId === tree.mapId &&
      meta.parentId === node.parentId &&
      meta.order > node.order
    ) {
      return withTopicMeta(el, { order: meta.order + 1 });
    }
    return el;
  });

  const style: BranchStyle = {
    stroke: node.branchColor ?? parent.branchColor ?? ROOT_STYLE.stroke,
    fill: node.branchFill ?? parent.branchFill ?? ROOT_STYLE.fill,
  };
  const topicId = uid("t");
  const meta: TopicMeta = {
    v: MINDMAP_META_VERSION,
    kind: "topic",
    mapId: tree.mapId,
    topicId,
    parentId: node.parentId,
    order: node.order + 1,
    depth: node.depth,
    collapsed: false,
    branchColor: style.stroke,
    branchFill: style.fill,
  };
  const size = measureTopic(text);
  const created = makeTopicElements({
    mapId: tree.mapId,
    topicId,
    meta,
    text,
    style,
    x: 0,
    y: 0,
    width: size.width,
    height: size.height,
  });
  await commitWithLayout(api, [...shifted, ...created], IMMEDIATE, [topicId]);
  return topicId;
}

/** Style of a node: its own, else nearest colored ancestor, else root style. */
function effectiveStyle(tree: BuiltTree, node: MindNode): BranchStyle {
  let cursor: MindNode | undefined = node;
  while (cursor) {
    if (cursor.branchColor) {
      return { stroke: cursor.branchColor, fill: cursor.branchFill ?? "#ffffff" };
    }
    cursor = cursor.parentId ? tree.byId.get(cursor.parentId) : undefined;
  }
  return ROOT_STYLE;
}

function withTopicMeta(
  el: ExcalidrawElement,
  patch: Partial<TopicMeta> & { map?: MapMeta },
): ExcalidrawElement {
  const any = el as AnyEl;
  const cd = any.customData as Record<string, unknown>;
  const merged = { ...(cd.mindmap as object), ...patch };
  return {
    ...el,
    customData: { ...cd, mindmap: merged },
    updated: Date.now(),
  } as ExcalidrawElement;
}

/* ---------------- deletion ---------------- */

function descendantsOf(tree: BuiltTree, topicId: string): Set<string> {
  const out = new Set<string>([topicId]);
  const walk = (n: MindNode) => {
    for (const c of n.children) {
      out.add(c.topicId);
      walk(c);
    }
  };
  const start = tree.byId.get(topicId);
  if (start) walk(start);
  return out;
}

/** Delete the whole branch of every selected topic (keep other content). */
export async function deleteBranch(
  api: ExcalidrawImperativeAPI,
): Promise<boolean> {
  const current = currentTopicId(api);
  const tids = current ? [current] : [];
  if (tids.length === 0) return false;
  const { trees } = buildAll(scene(api));
  const doomed = new Set<string>();
  for (const tid of tids) {
    for (const tree of trees.values()) {
      if (tree.byId.has(tid)) {
        for (const id of descendantsOf(tree, tid)) doomed.add(id);
      }
    }
  }
  if (doomed.size === 0) return false;
  if (useMindContext.getState().activeTopicId &&
      doomed.has(useMindContext.getState().activeTopicId!)) {
    useMindContext.getState().setActive(null);
  }

  const next = scene(api).filter((el) => {
    const meta = topicMeta(el);
    if (meta && doomed.has(meta.topicId)) return false;
    const conn = connectorMeta(el);
    if (conn && (doomed.has(conn.from) || doomed.has(conn.to))) return false;
    return true;
  });
  await commitWithLayout(api, next, IMMEDIATE);
  return true;
}

/* ---------------- collapse / expand ---------------- */

function stashSubtree(
  nodes: MindNode[],
  linkByTopic: Map<string, string | null>,
): CollapsedSubtree {
  const out: CollapsedNode[] = [];
  // nodes[0] is the collapsing node itself — stash its CHILDREN only.
  const walk = (n: MindNode) => {
    out.push({
      topicId: n.topicId,
      parentId: n.parentId,
      order: n.order,
      depth: n.depth,
      text: n.text,
      collapsed: n.collapsed,
      collapsedSubtree: n.meta.collapsedSubtree,
      branchColor: n.branchColor,
      branchFill: n.branchFill,
      icon: n.icon,
      note: n.meta.note,
      link: linkByTopic.get(n.topicId) ?? undefined,
      attachment: n.meta.attachment,
    });
    if (!n.collapsed) n.children.forEach(walk);
  };
  const root = nodes[0];
  if (root) root.children.forEach(walk);
  return { version: MINDMAP_META_VERSION, nodes: out };
}

function collectDescendantNodes(tree: BuiltTree, topicId: string): MindNode[] {
  const out: MindNode[] = [];
  const start = tree.byId.get(topicId);
  const walk = (n: MindNode) => {
    for (const c of n.children) {
      out.push(c);
      walk(c);
    }
  };
  if (start) walk(start);
  return out;
}

/** Rebuild elements for a stashed subtree (used on expand). */
function elementsFromStash(
  mapId: string,
  stash: CollapsedSubtree,
  fallbackStyle: BranchStyle,
): ExcalidrawElement[] {
  const out: ExcalidrawElement[] = [];
  for (const n of stash.nodes) {
    const style: BranchStyle = n.branchColor
      ? { stroke: n.branchColor, fill: n.branchFill ?? fallbackStyle.fill }
      : fallbackStyle;
    const size = measureTopic(n.text, n.icon);
    const meta: TopicMeta = {
      v: MINDMAP_META_VERSION,
      kind: "topic",
      mapId,
      topicId: n.topicId,
      parentId: n.parentId,
      order: n.order,
      depth: n.depth,
      collapsed: n.collapsed,
      collapsedSubtree: n.collapsedSubtree,
      branchColor: style.stroke,
      branchFill: style.fill,
      icon: n.icon,
      note: n.note,
      attachment: n.attachment,
    };
    const els = makeTopicElements({
      mapId,
      topicId: n.topicId,
      meta,
      text: n.text,
      style,
      x: 0,
      y: 0,
      width: size.width,
      height: size.height,
    });
    if (n.link) els[0] = { ...els[0], link: n.link } as ExcalidrawElement;
    out.push(...els);
  }
  return out;
}

async function expandIn(
  elements: ExcalidrawElement[],
  collapsed: MindNode,
): Promise<ExcalidrawElement[]> {
  const stash = collapsed.meta.collapsedSubtree;
  if (!stash) return elements;
  const style: BranchStyle = {
    stroke: collapsed.branchColor ?? ROOT_STYLE.stroke,
    fill: collapsed.branchFill ?? ROOT_STYLE.fill,
  };
  const recreated = elementsFromStash(collapsed.meta.mapId, stash, style);
  const cleared = elements.map((el) => {
    const meta = topicMeta(el);
    if (meta && meta.topicId === collapsed.topicId) {
      return withTopicMeta(el, { collapsed: false, collapsedSubtree: undefined });
    }
    return el;
  });
  return [...cleared, ...recreated];
}

/** Collapse or expand the selected topic's subtree. */
export async function toggleCollapse(
  api: ExcalidrawImperativeAPI,
): Promise<boolean> {
  const tid = currentTopicId(api);
  if (!tid) return false;
  const found = findNode(api, tid);
  if (!found) return false;
  const { tree, node, elements } = found;
  if (node.children.length === 0 && !node.collapsed) return false;

  if (!node.collapsed) {
    // collapse: stash descendants, remove their elements
    const descendants = collectDescendantNodes(tree, node.topicId);
    const linkByTopic = new Map<string, string | null>();
    for (const el of elements) {
      const meta = topicMeta(el);
      if (meta) linkByTopic.set(meta.topicId, (el as AnyEl).link as string | null);
    }
    const stash = stashSubtree([node, ...descendants], linkByTopic);
    const doomed = new Set(descendants.map((d) => d.topicId));
    const next = elements
      .filter((el) => {
        const meta = topicMeta(el);
        if (meta && doomed.has(meta.topicId)) return false;
        const conn = connectorMeta(el);
        if (conn && doomed.has(conn.to)) return false;
        return true;
      })
      .map((el) => {
        const meta = topicMeta(el);
        if (meta && meta.topicId === node.topicId) {
          return withTopicMeta(el, { collapsed: true, collapsedSubtree: stash });
        }
        return el;
      });
    await commitWithLayout(api, next, IMMEDIATE, [node.topicId]);
    return true;
  }

  // expand: recreate stashed descendants
  const next = await expandIn(elements, node);
  await commitWithLayout(api, next, IMMEDIATE, [node.topicId]);
  return true;
}

/* ---------------- reparent / direction / style / color ---------------- */

function depthDelta(node: MindNode, newDepth: number): number {
  return newDepth - node.depth;
}

function redepth(meta: TopicMeta, delta: number): Partial<TopicMeta> {
  return { depth: meta.depth + delta };
}

/** Move `topicId` under `newParentId` (drag & drop reparenting). */
export async function reparent(
  api: ExcalidrawImperativeAPI,
  topicId: string,
  newParentId: string,
  index?: number,
): Promise<boolean> {
  if (topicId === newParentId) return false;
  const found = findNode(api, topicId);
  if (!found) return false;
  const { tree, node, elements } = found;
  const parent = tree.byId.get(newParentId);
  if (!parent) return false;
  if (descendantsOf(tree, topicId).has(newParentId)) return false; // no cycles
  if (node.parentId === newParentId) {
    // same parent → pure reorder (drop position decides the slot)
    return reorder(elements, tree, node, parent, index, api);
  }

  const delta = depthDelta(node, parent.depth + 1);
  const moving = descendantsOf(tree, topicId);
  const insertAt =
    index ?? parent.children.filter((c) => c.topicId !== topicId).length;

  // renumber target siblings at/after the insertion point
  const targetSiblings = parent.children.filter((c) => c.topicId !== topicId);
  const shifted = targetSiblings
    .filter((c) => c.order >= insertAt)
    .map((c) => c.topicId);

  const style: BranchStyle = {
    stroke: parent.branchColor ?? ROOT_STYLE.stroke,
    fill: parent.branchFill ?? ROOT_STYLE.fill,
  };

  const next = elements.map((el) => {
    const meta = topicMeta(el);
    if (!meta || meta.mapId !== tree.mapId) return el;
    if (moving.has(meta.topicId)) {
      const patch: Partial<TopicMeta> = {
        ...redepth(meta, delta),
        branchColor: style.stroke,
        branchFill: style.fill,
      };
      if (meta.topicId === topicId) {
        patch.parentId = newParentId;
        patch.order = insertAt;
      }
      return withTopicMeta(el, patch);
    }
    if (shifted.includes(meta.topicId)) {
      return withTopicMeta(el, { order: meta.order + 1 });
    }
    return el;
  });

  await commitWithLayout(api, next, IMMEDIATE, [topicId]);
  return true;
}

async function reorder(
  elements: ExcalidrawElement[],
  tree: BuiltTree,
  node: MindNode,
  parent: MindNode,
  index: number | undefined,
  api: ExcalidrawImperativeAPI,
): Promise<boolean> {
  const others = parent.children
    .filter((c) => c.topicId !== node.topicId)
    .map((c) => ({ id: c.topicId, order: c.order }));
  const at = Math.max(0, Math.min(index ?? others.length, others.length));
  others.splice(at, 0, { id: node.topicId, order: -1 });
  const orderById = new Map(others.map((o, i) => [o.id, i]));

  const next = elements.map((el) => {
    const meta = topicMeta(el);
    if (!meta || meta.mapId !== tree.mapId) return el;
    const newOrder = orderById.get(meta.topicId);
    if (newOrder !== undefined && newOrder !== meta.order) {
      return withTopicMeta(el, { order: newOrder });
    }
    return el;
  });
  await commitWithLayout(api, next, IMMEDIATE, [node.topicId]);
  return true;
}

async function setRootMapMeta(
  api: ExcalidrawImperativeAPI,
  patch: Partial<MapMeta>,
): Promise<boolean> {
  const mapId = mapIdOfSelection(api);
  if (!mapId) return false;
  const elements = scene(api);
  const current = getMapMeta(elements, mapId);
  const next = elements.map((el) => {
    const meta = topicMeta(el);
    if (meta && meta.mapId === mapId && meta.parentId === null) {
      const any = el as AnyEl;
      const cd = any.customData as Record<string, unknown>;
      return {
        ...el,
        customData: {
          ...cd,
          mindmap: { ...(cd.mindmap as object), map: { ...current, ...patch } },
        },
        updated: Date.now(),
      } as ExcalidrawElement;
    }
    return el;
  });
  await commitWithLayout(api, next, IMMEDIATE);
  return true;
}

export function setDirection(
  api: ExcalidrawImperativeAPI,
  direction: MindDirection,
): Promise<boolean> {
  return setRootMapMeta(api, { direction });
}

export function setStrategy(
  api: ExcalidrawImperativeAPI,
  strategy: MindLayoutStrategy,
): Promise<boolean> {
  return setRootMapMeta(api, { strategy });
}

/** Recolor the selected topic's whole branch (custom hex or auto palette). */
export async function recolorBranch(
  api: ExcalidrawImperativeAPI,
  stroke?: string,
): Promise<boolean> {
  const tid = currentTopicId(api);
  if (!tid) return false;
  const found = findNode(api, tid);
  if (!found) return false;
  const { tree, node, elements } = found;

  let style: BranchStyle;
  if (stroke) {
    style = styleForCustomStroke(stroke);
  } else {
    // back to automatic: palette index of the root branch this belongs to
    let cursor: MindNode = node;
    while (cursor.parentId) {
      const p = tree.byId.get(cursor.parentId);
      if (!p) break;
      cursor = p;
    }
    const rootIndex = Math.max(
      0,
      tree.root.children.findIndex((c) => c.topicId === cursor.topicId),
    );
    style = cursor.topicId === node.topicId ? ROOT_STYLE : autoStyle(rootIndex);
  }

  const branch = descendantsOf(tree, tid);
  const next = elements.map((el) => {
    const meta = topicMeta(el);
    if (meta && branch.has(meta.topicId)) {
      return withTopicMeta(el, {
        branchColor: style.stroke,
        branchFill: style.fill,
      });
    }
    return el;
  });
  await commitWithLayout(api, next, IMMEDIATE, [tid]);
  return true;
}

/** Set icon / note / attachment / hyperlink on the selected topic. */
export async function setTopicDecorations(
  api: ExcalidrawImperativeAPI,
  patch: {
    icon?: string | null;
    note?: string | null;
    attachment?: { name: string; url?: string } | null;
    link?: string | null;
  },
): Promise<boolean> {
  const tid = currentTopicId(api);
  if (!tid) return false;
  const found = findNode(api, tid);
  if (!found) return false;
  const { node, elements } = found;
  const rectId = topicRectId(tid);

  const next = elements.map((el) => {
    const meta = topicMeta(el);
    if (meta && meta.topicId === tid) {
      const cd = (el as AnyEl).customData as Record<string, unknown>;
      const merged: Record<string, unknown> = { ...(cd.mindmap as object) };
      for (const key of ["icon", "note", "attachment"] as const) {
        const value = patch[key];
        if (value !== undefined) {
          if (value === null) delete merged[key];
          else merged[key] = value;
        }
      }
      let rect = {
        ...el,
        customData: { ...cd, mindmap: merged },
        updated: Date.now(),
      } as ExcalidrawElement;
      if (patch.link !== undefined) {
        rect = { ...rect, link: patch.link } as ExcalidrawElement;
      }
      return rect;
    }
    if (
      patch.icon !== undefined &&
      el.type === "text" &&
      (el as { containerId?: string | null }).containerId === rectId
    ) {
      const label = displayText(
        stripIconPrefix(node.text, node.meta.icon),
        patch.icon ?? undefined,
      );
      return {
        ...el,
        text: label,
        originalText: label,
        updated: Date.now(),
      } as ExcalidrawElement;
    }
    return el;
  });

  await commitWithLayout(api, next, IMMEDIATE, [rectId]);
  return true;
}

/* ---------------- interchange ---------------- */

/** Export the selected (or only) map as Markdown or OPML. */
export function exportOutline(
  api: ExcalidrawImperativeAPI,
  kind: "markdown" | "opml",
): string | null {
  const elements = scene(api);
  const { trees } = buildAll(elements);
  if (trees.size === 0) return null;

  const selectedMap = mapIdOfSelection(api);
  const mapId = selectedMap && trees.has(selectedMap) ? selectedMap : trees.keys().next().value;
  if (!mapId) return null;
  const tree = trees.get(mapId)!;
  const outline = treeToOutline(tree.root);
  return kind === "markdown"
    ? outlineToMarkdown(outline)
    : outlineToOpml(outline, tree.root.text);
}

/** Build topic elements for an outline (shared by new-map & branch import). */
function outlineElements(
  outline: OutlineNode,
  opts: {
    mapId: string;
    parentId: string | null;
    depth: number;
    order: number;
    style: BranchStyle;
  },
): { elements: ExcalidrawElement[]; rootTopicId: string } {
  const topicId = uid("t");
  const meta: TopicMeta = {
    v: MINDMAP_META_VERSION,
    kind: "topic",
    mapId: opts.mapId,
    topicId,
    parentId: opts.parentId,
    order: opts.order,
    depth: opts.depth,
    collapsed: false,
    branchColor: opts.style.stroke,
    branchFill: opts.style.fill,
    icon: outline.icon,
    note: outline.note,
    ...(outline.link ? {} : {}),
  };
  const size = measureTopic(outline.text, outline.icon);
  const els = makeTopicElements({
    mapId: opts.mapId,
    topicId,
    meta,
    text: outline.text,
    style: opts.style,
    x: 0,
    y: 0,
    width: size.width,
    height: size.height,
  });
  if (outline.link) els[0] = { ...els[0], link: outline.link } as ExcalidrawElement;

  const out = [...els];
  outline.children.forEach((child, i) => {
    const sub = outlineElements(child, {
      mapId: opts.mapId,
      parentId: topicId,
      depth: opts.depth + 1,
      order: i,
      style: opts.style, // whole imported tree keeps one branch color per level-1
    });
    out.push(...sub.elements);
  });
  return { elements: out, rootTopicId: topicId };
}

/**
 * Import an outline. `branch` attaches it under the selected topic;
 * `new` creates a fresh map.
 */
export async function importOutline(
  api: ExcalidrawImperativeAPI,
  outline: OutlineNode,
  mode: "new" | "branch",
): Promise<string | null> {
  if (mode === "branch") {
    const tid = currentTopicId(api);
    if (tid) {
      const found = findNode(api, tid);
      if (found) {
        const { tree, node, elements } = found;
        const order = node.children.length;
        const style: BranchStyle = {
          stroke: node.branchColor ?? ROOT_STYLE.stroke,
          fill: node.branchFill ?? ROOT_STYLE.fill,
        };
        // the outline root becomes the first child of the selection
        const sub = outlineElements(outline, {
          mapId: tree.mapId,
          parentId: node.topicId,
          depth: node.depth + 1,
          order,
          style,
        });
        await commitWithLayout(api, [...elements, ...sub.elements], IMMEDIATE, [
          sub.rootTopicId,
        ]);
        return tree.mapId;
      }
    }
    // no selection → fall through to a new map
  }

  const mapId = uid("map");
  const rootStyle = ROOT_STYLE;
  const sub = outlineElements(outline, {
    mapId,
    parentId: null,
    depth: 0,
    order: 0,
    style: rootStyle,
  });
  const mapMeta: MapMeta = { ...DEFAULT_MAP_META };
  // attach map meta to the created root
  const withMeta = sub.elements.map((el) => {
    if (topicMeta(el)?.topicId === sub.rootTopicId) {
      const any = el as AnyEl;
      const cd = any.customData as Record<string, unknown>;
      return {
        ...el,
        customData: { ...cd, mindmap: { ...(cd.mindmap as object), map: mapMeta } },
      } as ExcalidrawElement;
    }
    return el;
  });
  await commitWithLayout(api, [...scene(api), ...withMeta], IMMEDIATE, [
    sub.rootTopicId,
  ]);
  return mapId;
}

/* ---------------- drag & drop resolution ---------------- */

function elementCenter(el: ExcalidrawElement): { x: number; y: number } {
  return { x: el.x + el.width / 2, y: el.y + el.height / 2 };
}

function inside(
  p: { x: number; y: number },
  el: ExcalidrawElement,
  pad = 0,
): boolean {
  return (
    p.x >= el.x - pad &&
    p.x <= el.x + el.width + pad &&
    p.y >= el.y - pad &&
    p.y <= el.y + el.height + pad
  );
}

/**
 * After a topic was dragged: reparent it onto the topic under its drop
 * point, or snap it back (auto layout) when dropped on empty canvas.
 * Returns true when a reparent happened.
 */
export async function resolveTopicMove(
  api: ExcalidrawImperativeAPI,
): Promise<boolean> {
  const elements = scene(api);
  const { trees } = buildAll(elements);
  if (trees.size === 0) return false;

  // find topics whose position differs from the last applied layout
  const moved: Array<{ topicId: string; mapId: string }> = [];
  for (const el of elements) {
    const meta = topicMeta(el);
    if (!meta) continue;
    const last = runtime.positions.get(meta.topicId);
    if (last && (Math.abs(last.x - el.x) > 1 || Math.abs(last.y - el.y) > 1)) {
      moved.push({ topicId: meta.topicId, mapId: meta.mapId });
    }
  }
  if (moved.length !== 1) {
    if (moved.length > 1) {
      await relayout(api, LAZY); // group drag → snap everything back
    }
    return false;
  }

  const { topicId, mapId } = moved[0];
  const tree = trees.get(mapId);
  const node = tree?.byId.get(topicId);
  const el = elements.find(
    (e) => topicMeta(e)?.topicId === topicId && e.type === "rectangle",
  );
  if (!tree || !node || !el) return false;
  if (node.parentId === null) {
    await relayout(api, LAZY); // root never moves
    return false;
  }

  const center = elementCenter(el);
  const forbidden = descendantsOf(tree, topicId);
  let target: MindNode | null = null;
  for (const candidate of tree.nodes) {
    if (forbidden.has(candidate.topicId)) continue;
    if (candidate.topicId === topicId) continue;
    const targetEl = elements.find(
      (e) =>
        topicMeta(e)?.topicId === candidate.topicId && e.type === "rectangle",
    );
    if (targetEl && inside(center, targetEl, 12)) {
      target = candidate;
      break;
    }
  }

  if (target) {
    // insert before/after the target depending on drop half (direction-aware)
    const targetEl = elements.find(
      (e) => topicMeta(e)?.topicId === target!.topicId && e.type === "rectangle",
    )!;
    const meta = getMapMeta(elements, mapId);
    const horizontal =
      meta.direction === "right" ||
      meta.direction === "left" ||
      meta.direction === "bilateral";
    const before = horizontal
      ? center.y < targetEl.y + targetEl.height / 2
      : center.x < targetEl.x + targetEl.width / 2;
    const siblings = target.children
      .filter((c) => c.topicId !== topicId)
      .sort((a, b) => a.order - b.order);
    let index = siblings.length;
    if (before) {
      // place before the first sibling whose center is past the drop point
      index = 0;
      for (let i = 0; i < siblings.length; i++) {
        const sib = elements.find(
          (e) => topicMeta(e)?.topicId === siblings[i].topicId,
        );
        if (!sib) continue;
        const after = horizontal
          ? sib.y + sib.height / 2 > center.y
          : sib.x + sib.width / 2 > center.x;
        if (after) {
          index = i;
          break;
        }
      }
    } else {
      index = siblings.length;
    }
    return reparent(api, topicId, target.topicId, index);
  }

  await relayout(api, LAZY); // dropped on empty canvas → snap back
  return false;
}

export { topicRectId, topicTextId, makeConnectorElement, displayText };
