import { beforeEach, describe, expect, it } from "vitest";
import { useWorkspace } from "./workspace";

const freshWorkspace = () => {
  useWorkspace.setState({
    tabs: {},
    groups: [{ id: "group_1", tabIds: [], activeTabId: null }],
    activeGroupId: "group_1",
    orientation: "horizontal",
    sizes: [100],
    hydrated: false,
  });
};

beforeEach(freshWorkspace);

describe("workspace — opening tabs", () => {
  it("creates a tab in the active group for a new document", () => {
    const r = useWorkspace.getState().ensureTab("doc_a");
    expect(r.alreadyOpen).toBe(false);
    const s = useWorkspace.getState();
    expect(Object.keys(s.tabs)).toHaveLength(1);
    expect(s.groups[0].tabIds).toEqual([r.tabId]);
    expect(s.groups[0].activeTabId).toBe(r.tabId);
  });

  it("reuses and focuses the existing tab when the same document opens again", () => {
    const first = useWorkspace.getState().ensureTab("doc_a");
    // activate nothing else; open same doc → must NOT create a second tab
    const second = useWorkspace.getState().ensureTab("doc_a");
    expect(second.alreadyOpen).toBe(true);
    expect(second.tabId).toBe(first.tabId);
    expect(Object.keys(useWorkspace.getState().tabs)).toHaveLength(1);
  });

  it("opens a second document as a separate tab (side by side tabs)", () => {
    const r1 = useWorkspace.getState().ensureTab("doc_a");
    const r2 = useWorkspace.getState().ensureTab("doc_b");
    const s = useWorkspace.getState();
    expect(Object.keys(s.tabs)).toHaveLength(2);
    expect(s.groups[0].tabIds).toEqual([r1.tabId, r2.tabId]);
    expect(s.groups[0].activeTabId).toBe(r2.tabId);
  });
});

describe("workspace — split editor", () => {
  it("split creates a second group seeded with a view of the active document", () => {
    const { tabId } = useWorkspace.getState().ensureTab("doc_a");
    const gid = useWorkspace.getState().split("horizontal");
    expect(gid).toBeTruthy();
    const s = useWorkspace.getState();
    expect(s.groups).toHaveLength(2);
    // Second group holds ANOTHER view of doc_a (side-by-side, same doc)
    const secondGroup = s.groups[1];
    expect(secondGroup.tabIds).toHaveLength(1);
    expect(s.tabs[secondGroup.tabIds[0]].docId).toBe("doc_a");
    expect(s.tabs[tabId].docId).toBe("doc_a");
    expect(s.sizes).toHaveLength(2);
    expect(s.orientation).toBe("horizontal");
  });

  it("supports vertical stacking orientation", () => {
    useWorkspace.getState().ensureTab("doc_a");
    useWorkspace.getState().split("vertical");
    expect(useWorkspace.getState().orientation).toBe("vertical");
  });
});

describe("workspace — moving tabs between groups", () => {
  it("moves a tab from one group to another at a given index", () => {
    const a = useWorkspace.getState().ensureTab("doc_a");
    useWorkspace.getState().split("horizontal"); // group_2 gets its own view of doc_a
    const s0 = useWorkspace.getState();
    const group2 = s0.groups[1].id;
    // open a distinct doc in group 1 so we move THAT one
    useWorkspace.getState().activateGroup("group_1");
    const b = useWorkspace.getState().ensureTab("doc_b");
    expect(useWorkspace.getState().groups[0].tabIds).toContain(b.tabId);

    useWorkspace.getState().moveTab(b.tabId, group2, 0);
    const s = useWorkspace.getState();
    expect(s.groups[0].tabIds).not.toContain(b.tabId);
    expect(s.groups[1].tabIds[0]).toBe(b.tabId);
    expect(s.activeGroupId).toBe(group2);
    expect(a.tabId).toBeTruthy();
  });

  it("reorders within the same group", () => {
    const a = useWorkspace.getState().ensureTab("doc_a");
    const b = useWorkspace.getState().ensureTab("doc_b");
    useWorkspace.getState().moveTab(b.tabId, "group_1", 0);
    expect(useWorkspace.getState().groups[0].tabIds).toEqual([
      b.tabId,
      a.tabId,
    ]);
  });
});

describe("workspace — closing tabs and groups", () => {
  it("closing a tab activates a neighbour", () => {
    const a = useWorkspace.getState().ensureTab("doc_a");
    const b = useWorkspace.getState().ensureTab("doc_b");
    useWorkspace.getState().closeTab(b.tabId);
    const g = useWorkspace.getState().groups[0];
    expect(g.tabIds).toEqual([a.tabId]);
    expect(g.activeTabId).toBe(a.tabId);
  });

  it("collapses an empty extra group but keeps the last group", () => {
    useWorkspace.getState().ensureTab("doc_a");
    const gid = useWorkspace.getState().split("horizontal");
    // close the only tab of the new group
    const newGroup = useWorkspace.getState().groups[1];
    useWorkspace.getState().closeTab(newGroup.tabIds[0]);
    const s = useWorkspace.getState();
    expect(s.groups).toHaveLength(1);
    expect(s.sizes).toHaveLength(1);
    expect(gid).toBeTruthy();
  });

  it("closeGroup merges its tabs into the remaining group (never loses tabs)", () => {
    useWorkspace.getState().ensureTab("doc_a");
    useWorkspace.getState().split("horizontal");
    useWorkspace.getState().activateGroup("group_1");
    useWorkspace.getState().ensureTab("doc_b");
    const before = Object.keys(useWorkspace.getState().tabs).length;
    expect(before).toBe(3); // doc_a view1 + doc_a view2 + doc_b

    useWorkspace.getState().closeGroup("group_1");
    const s = useWorkspace.getState();
    expect(s.groups).toHaveLength(1);
    // all remaining tabs live in the surviving group
    expect(s.groups[0].tabIds).toHaveLength(3);
    expect(Object.keys(s.tabs)).toHaveLength(3);
  });

  it("refuses to close the last group", () => {
    useWorkspace.getState().closeGroup("group_1");
    expect(useWorkspace.getState().groups).toHaveLength(1);
  });
});

describe("workspace — nextTab cycling", () => {
  it("cycles forward and backward through tabs", () => {
    const a = useWorkspace.getState().ensureTab("doc_a");
    const b = useWorkspace.getState().ensureTab("doc_b");
    // active is b (last opened); forward wraps to a
    useWorkspace.getState().nextTab(1);
    expect(useWorkspace.getState().groups[0].activeTabId).toBe(a.tabId);
    // backward wraps to b
    useWorkspace.getState().nextTab(-1);
    expect(useWorkspace.getState().groups[0].activeTabId).toBe(b.tabId);
  });
});

describe("workspace — snapshot & hydrate (restart restore)", () => {
  it("round-trips through snapshot/hydrate", () => {
    useWorkspace.getState().ensureTab("doc_a");
    useWorkspace.getState().split("horizontal");
    const snap = useWorkspace.getState().snapshot();

    freshWorkspace();
    expect(useWorkspace.getState().groups[0].tabIds).toHaveLength(0);

    useWorkspace.getState().hydrate(snap);
    const s = useWorkspace.getState();
    expect(s.groups).toHaveLength(2);
    expect(Object.keys(s.tabs)).toHaveLength(2);
    expect(s.orientation).toBe(snap.orientation);
  });
});
