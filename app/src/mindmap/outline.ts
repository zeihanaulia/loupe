/**
 * Markdown outline + OPML interchange for mind maps.
 *
 * Outline model is shared: depth-based tree. Markdown uses ATX headings
 * (H1…H6 → depth 0…5; deeper topics are capped at H6 on export).
 * OPML uses nested <outline text="…"> elements.
 */
import type { CollapsedNode, CollapsedSubtree } from "./types";
import type { MindNode } from "./tree";

export interface OutlineNode {
  text: string;
  icon?: string;
  note?: string;
  link?: string;
  children: OutlineNode[];
}

/* ---------------- tree → outline ---------------- */

/** Export the FULL logical content, including collapsed subtrees (stash). */
export function treeToOutline(node: MindNode): OutlineNode {
  const out: OutlineNode = {
    text: node.text,
    icon: node.icon,
    children: [],
  };
  if (!node.collapsed) {
    out.children = node.children.map(treeToOutline);
  } else if (node.meta.collapsedSubtree) {
    out.children = stashToOutline(
      node.meta.collapsedSubtree,
      node.topicId,
    );
  }
  return out;
}

function stashToOutline(
  stash: CollapsedSubtree,
  parentId: string,
): OutlineNode[] {
  const children = stash.nodes.filter((n) => n.parentId === parentId);
  return children
    .sort((a, b) => a.order - b.order)
    .map((n) => ({
      text: n.text,
      icon: n.icon,
      note: n.note,
      link: n.link,
      children: stashToOutline(stash, n.topicId),
    }));
}

/* ---------------- markdown ---------------- */

const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const BULLET_RE = /^(\s*)[-*+]\s+(.*)$/;

export function outlineToMarkdown(root: OutlineNode): string {
  const lines: string[] = [];
  const walk = (node: OutlineNode, depth: number) => {
    const label = node.icon ? `${node.icon} ${node.text}` : node.text;
    if (depth <= 5) {
      lines.push(`${"#".repeat(depth + 1)} ${label}`);
    } else {
      lines.push(`${"  ".repeat(depth - 6)}- ${label}`);
    }
    if (node.note) lines.push(`> ${node.note}`);
    node.children.forEach((c) => walk(c, depth + 1));
  };
  walk(root, 0);
  return `${lines.join("\n")}\n`;
}

/**
 * Parse a markdown outline. Headings set absolute depth (n-1); bullets use
 * indentation depth. Returns null when no structure was found.
 */
export function markdownToOutline(source: string): OutlineNode | null {
  const roots: OutlineNode[] = [];
  const stack: OutlineNode[] = []; // ancestors for the current line

  for (const rawLine of source.split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    // "> note" lines attach to the node above them (round-trips our export)
    if (/^\s*>/.test(rawLine)) {
      const cur = stack[stack.length - 1];
      if (cur && !cur.note) cur.note = rawLine.replace(/^\s*>\s?/, "").trim();
      continue;
    }
    const heading = HEADING_RE.exec(rawLine);
    const bullet = BULLET_RE.exec(rawLine);
    if (!heading && !bullet) continue;

    const depth = heading
      ? heading[1].length - 1
      : Math.floor((bullet![1].replace(/\t/g, "  ").length || 0) / 2);
    const raw = decodeMd((heading ? heading[2] : bullet![2]).trim());
    // split a leading emoji into the icon field (round-trips our exporter)
    const iconMatch = /^(\p{Extended_Pictographic}+)\s+(.*)$/u.exec(raw);
    const text = iconMatch ? iconMatch[2] : raw;

    const node: OutlineNode = {
      text,
      icon: iconMatch ? iconMatch[1] : undefined,
      children: [],
    };
    while (stack.length > depth) stack.pop();
    if (stack.length === depth && depth > 0) {
      stack[depth - 1].children.push(node);
    } else if (depth === 0) {
      roots.push(node);
    } else {
      // indentation jumped past the available parents — attach to nearest
      const parent = stack[stack.length - 1];
      if (parent) parent.children.push(node);
      else roots.push(node);
    }
    stack.length = depth;
    stack.push(node);
  }

  if (roots.length === 0) return null;
  if (roots.length === 1) return roots[0];
  return { text: "Mind Map", children: roots };
}

function decodeMd(s: string): string {
  return s.replace(/^>\s?/, "");
}

/* ---------------- OPML ---------------- */

export function outlineToOpml(root: OutlineNode, title = "Loupe Mind Map"): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const walk = (n: OutlineNode): string => {
    const attrs = [`text="${esc(n.icon ? `${n.icon} ${n.text}` : n.text)}"`];
    if (n.note) attrs.push(`_note="${esc(n.note)}"`);
    if (n.link) attrs.push(`url="${esc(n.link)}"`);
    const kids = n.children.map(walk).join("");
    return kids
      ? `<outline ${attrs.join(" ")}>${kids}</outline>`
      : `<outline ${attrs.join(" ")} />`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n<head>\n<title>${esc(title)}</title>\n</head>\n<body>\n${walk(root)}\n</body>\n</opml>\n`;
}

/** Parse OPML via the platform DOMParser (browser + jsdom both provide it). */
export function opmlToOutline(source: string): OutlineNode | null {
  const doc = new DOMParser().parseFromString(source, "application/xml");
  if (doc.querySelector("parsererror")) return null;
  const body = doc.querySelector("body");
  if (!body) return null;

  const walk = (el: Element): OutlineNode => {
    const raw = el.getAttribute("text") ?? el.getAttribute("title") ?? "";
    const match = /^(\p{Extended_Pictographic}+)\s+(.*)$/u.exec(raw);
    const note = el.getAttribute("_note") ?? undefined;
    const link = el.getAttribute("url") ?? undefined;
    const node: OutlineNode = {
      text: match ? match[2] : raw,
      icon: match ? match[1] : undefined,
      note,
      link,
      children: Array.from(el.querySelectorAll(":scope > outline")).map(walk),
    };
    return node;
  };

  const outlines = Array.from(body.querySelectorAll(":scope > outline"));
  if (outlines.length === 0) return null;
  const roots = outlines.map(walk);
  if (roots.length === 1) return roots[0];
  return { text: "Mind Map", children: roots };
}

/* ---------------- stash ↔ outline (import into a collapsed branch) ---- */

export function collapsedNodesToOutline(nodes: CollapsedNode[]): OutlineNode[] {
  const childrenOf = (parentId: string | null): OutlineNode[] =>
    nodes
      .filter((n) => n.parentId === parentId)
      .sort((a, b) => a.order - b.order)
      .map((n) => ({
        text: n.text,
        icon: n.icon,
        note: n.note,
        link: n.link,
        children: childrenOf(n.topicId),
      }));
  return childrenOf(null);
}
