import { describe, expect, it } from "vitest";
import {
  markdownToOutline,
  outlineToMarkdown,
  opmlToOutline,
  outlineToOpml,
  treeToOutline,
  type OutlineNode,
} from "./outline";
import { buildTree } from "./tree";
import { MINDMAP_META_VERSION, type TopicMeta } from "./types";
import type { MindNode } from "./tree";

describe("markdown outline", () => {
  const sample: OutlineNode = {
    text: "Central Topic",
    icon: "🎯",
    children: [
      { text: "Research", children: [{ text: "Sources", children: [] }] },
      { text: "Build", note: "ship it", children: [] },
      { text: "Deep", children: [] },
    ],
  };

  it("round-trips headings + icon + notes", () => {
    const md = outlineToMarkdown(sample);
    expect(md).toContain("# 🎯 Central Topic");
    expect(md).toContain("## Research");
    expect(md).toContain("### Sources");
    expect(md).toContain("> ship it");

    const back = markdownToOutline(md)!;
    expect(back.text).toBe("Central Topic");
    expect(back.icon).toBe("🎯");
    expect(back.children.map((c) => c.text)).toEqual([
      "Research",
      "Build",
      "Deep",
    ]);
    expect(back.children[0].children[0].text).toBe("Sources");
    expect(back.children[1].note).toBe("ship it");
  });

  it("parses plain bullet outlines", () => {
    const md = ["- Root", "  - Child", "  - Child 2"].join("\n");
    const back = markdownToOutline(md)!;
    expect(back.text).toBe("Root");
    expect(back.children.map((c) => c.text)).toEqual(["Child", "Child 2"]);
  });

  it("wraps multiple top-level bullets under a synthetic root", () => {
    const back = markdownToOutline("- Root\n- Root 2")!;
    expect(back.text).toBe("Mind Map");
    expect(back.children.map((c) => c.text)).toEqual(["Root", "Root 2"]);
  });

  it("wraps multiple top-level nodes under a synthetic root", () => {
    const back = markdownToOutline("# One\n# Two")!;
    expect(back.text).toBe("Mind Map");
    expect(back.children.map((c) => c.text)).toEqual(["One", "Two"]);
  });

  it("returns null for unstructured text", () => {
    expect(markdownToOutline("just a paragraph\nof prose")).toBeNull();
  });
});

describe("OPML outline", () => {
  const sample: OutlineNode = {
    text: "Plan",
    children: [
      { text: "Phase 1", link: "https://example.com", children: [] },
      { text: "Phase 2", note: "later", children: [] },
    ],
  };

  it("round-trips through XML with escaping", () => {
    const xml = outlineToOpml(sample, "My Map");
    expect(xml).toContain('<opml version="2.0">');
    expect(xml).toContain('text="Plan"');
    expect(xml).toContain('url="https://example.com"');

    const back = opmlToOutline(xml)!;
    expect(back.text).toBe("Plan");
    expect(back.children.map((c) => c.text)).toEqual(["Phase 1", "Phase 2"]);
    expect(back.children[0].link).toBe("https://example.com");
    expect(back.children[1].note).toBe("later");
  });

  it("escapes XML special characters", () => {
    const xml = outlineToOpml({ text: 'A < B & "C"', children: [] });
    expect(xml).toContain("A &lt; B &amp; &quot;C&quot;");
    const back = opmlToOutline(xml)!;
    expect(back.text).toBe('A < B & "C"');
  });

  it("returns null for invalid XML", () => {
    expect(opmlToOutline("<opml><body><outline")).toBeNull();
  });
});

function meta(topicId: string, parentId: string | null, order = 0): TopicMeta {
  return {
    v: MINDMAP_META_VERSION,
    kind: "topic",
    mapId: "m1",
    topicId,
    parentId,
    order,
    depth: 0,
    collapsed: false,
  };
}

function node(topicId: string, parentId: string | null, children: MindNode[], order = 0): MindNode {
  return {
    topicId,
    elementId: `mmT_${topicId}`,
    text: topicId,
    width: 160,
    height: 48,
    depth: 0,
    order,
    collapsed: false,
    parentId,
    children,
    meta: meta(topicId, parentId, order),
  };
}

describe("treeToOutline", () => {
  it("includes stashed content of collapsed subtrees", () => {
    const child = node("child", "root", []);
    const root: MindNode = {
      ...node("root", null, [child]),
      collapsed: true,
      meta: {
        ...meta("root", null),
        collapsed: true,
        collapsedSubtree: {
          version: MINDMAP_META_VERSION,
          nodes: [
            {
              topicId: "child",
              parentId: "root",
              order: 0,
              depth: 1,
              text: "Hidden child",
              collapsed: false,
              note: "kept while collapsed",
            },
          ],
        },
      },
    };
    const outline = treeToOutline(root);
    expect(outline.children).toHaveLength(1);
    expect(outline.children[0].text).toBe("Hidden child");
    expect(outline.children[0].note).toBe("kept while collapsed");
  });

  it("builds from buildTree output", () => {
    const tree = buildTree(
      "m1",
      [
        { meta: meta("root", null), elementId: "mmT_root", text: "R" },
        { meta: meta("c", "root", 0), elementId: "mmT_c", text: "C" },
      ],
      new Map(),
    )!;
    const outline = treeToOutline(tree.root);
    expect(outline.text).toBe("R");
    expect(outline.children[0].text).toBe("C");
  });
});
