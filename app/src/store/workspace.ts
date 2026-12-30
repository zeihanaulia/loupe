import { create } from "zustand";
import type {
  GroupState,
  SplitOrientation,
  TabState,
  WorkspaceSnapshot,
} from "../types";

let seq = 0;
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${seq++}`;

interface WorkspaceStore {
  tabs: Record<string, TabState>;
  groups: GroupState[];
  activeGroupId: string;
  orientation: SplitOrientation;
  sizes: number[];
  hydrated: boolean;

  hydrate(snapshot: WorkspaceSnapshot | null): void;
  snapshot(): WorkspaceSnapshot;

  /** Create a tab for docId in `groupId`, or focus it if already open. */
  ensureTab(docId: string, groupId?: string): { tabId: string; alreadyOpen: boolean };
  focusTab(tabId: string): void;
  closeTab(tabId: string): void;
  activateGroup(groupId: string): void;
  moveTab(tabId: string, targetGroupId: string, index: number): void;
  /** Split: new group right/below, seeded with a second view of active doc. */
  split(orientation: SplitOrientation): string | null;
  closeGroup(groupId: string): void;
  setSizes(sizes: number[]): void;
  setOrientation(orientation: SplitOrientation): void;
  nextTab(delta: number): void;
}

function groupOf(
  groups: GroupState[],
  tabId: string,
): GroupState | undefined {
  return groups.find((g) => g.tabIds.includes(tabId));
}

function normalizeSizes(groups: GroupState[]): number[] {
  const n = groups.length;
  if (n === 0) return [];
  const each = 100 / n;
  return Array.from({ length: n }, () => each);
}

/** The oldest surviving tab owns editing for a document shared by multiple views. */
export function editableTabForDoc(tabs: Record<string, TabState>, docId: string): string | null {
  return Object.values(tabs).find((tab) => tab.docId === docId)?.id ?? null;
}

export const useWorkspace = create<WorkspaceStore>((set, get) => ({
  tabs: {},
  groups: [
    { id: "group_1", tabIds: [], activeTabId: null },
  ],
  activeGroupId: "group_1",
  orientation: "horizontal",
  sizes: [100],
  hydrated: false,

  hydrate(snapshot) {
    if (!snapshot || snapshot.groups.length === 0) return;
    const groups = snapshot.groups.filter((g) =>
      g.tabIds.every((id) => snapshot.tabs[id]),
    );
    if (groups.length === 0) return;
    set({
      tabs: snapshot.tabs,
      groups,
      activeGroupId: groups.some((g) => g.id === snapshot.activeGroupId)
        ? snapshot.activeGroupId
        : groups[0].id,
      orientation: snapshot.orientation,
      sizes:
        snapshot.sizes.length === groups.length
          ? snapshot.sizes
          : normalizeSizes(groups),
      hydrated: true,
    });
  },

  snapshot() {
    const s = get();
    return {
      tabs: s.tabs,
      groups: s.groups,
      activeGroupId: s.activeGroupId,
      orientation: s.orientation,
      sizes: s.sizes,
    };
  },

  ensureTab(docId, groupId) {
    const s = get();
    // Already open anywhere → focus existing tab (spec: reuse, don't duplicate).
    const existing = Object.values(s.tabs).find((t) => t.docId === docId);
    if (existing) {
      const g = groupOf(s.groups, existing.id)!;
      set({
        tabs: s.tabs,
        groups: s.groups.map((x) =>
          x.id === g.id ? { ...x, activeTabId: existing.id } : x,
        ),
        activeGroupId: g.id,
      });
      return { tabId: existing.id, alreadyOpen: true };
    }
    const targetId = groupId ?? s.activeGroupId;
    const target = s.groups.find((g) => g.id === targetId) ?? s.groups[0];
    const tab: TabState = { id: uid("tab"), docId };
    set({
      tabs: { ...s.tabs, [tab.id]: tab },
      groups: s.groups.map((g) =>
        g.id === target.id
          ? { ...g, tabIds: [...g.tabIds, tab.id], activeTabId: tab.id }
          : g,
      ),
      activeGroupId: target.id,
    });
    return { tabId: tab.id, alreadyOpen: false };
  },

  focusTab(tabId) {
    const s = get();
    const g = groupOf(s.groups, tabId);
    if (!g) return;
    set({
      groups: s.groups.map((x) =>
        x.id === g.id ? { ...x, activeTabId: tabId } : x,
      ),
      activeGroupId: g.id,
    });
  },

  closeTab(tabId) {
    const s = get();
    if (!s.tabs[tabId]) return;
    const { [tabId]: _removed, ...restTabs } = s.tabs;
    let groups = s.groups.map((g) => {
      if (!g.tabIds.includes(tabId)) return g;
      const idx = g.tabIds.indexOf(tabId);
      const tabIds = g.tabIds.filter((id) => id !== tabId);
      let activeTabId = g.activeTabId;
      if (g.activeTabId === tabId) {
        activeTabId = tabIds[Math.min(idx, tabIds.length - 1)] ?? null;
      }
      return { ...g, tabIds, activeTabId };
    });
    // Empty extra groups collapse (never collapse the last group).
    if (groups.length > 1) {
      groups = groups.filter((g) => g.tabIds.length > 0 || groups.length === 1);
      if (!groups.some((g) => g.id === s.activeGroupId)) {
        set({
          tabs: restTabs,
          groups,
          activeGroupId: groups[0].id,
          sizes: normalizeSizes(groups),
        });
        return;
      }
    }
    set((st) => ({
      tabs: restTabs,
      groups,
      sizes: groups.length === st.sizes.length ? st.sizes : normalizeSizes(groups),
    }));
  },

  activateGroup(groupId) {
    set({ activeGroupId: groupId });
  },

  moveTab(tabId, targetGroupId, index) {
    const s = get();
    if (!s.tabs[tabId]) return;
    const source = groupOf(s.groups, tabId);
    const target = s.groups.find((g) => g.id === targetGroupId);
    if (!source || !target) return;

    const groups = s.groups.map((g) => {
      if (g.id === source.id && g.id === target.id) {
        const without = g.tabIds.filter((id) => id !== tabId);
        const clamped = Math.max(0, Math.min(index, without.length));
        without.splice(clamped, 0, tabId);
        return { ...g, tabIds: without, activeTabId: tabId };
      }
      if (g.id === source.id) {
        const tabIds = g.tabIds.filter((id) => id !== tabId);
        const activeTabId =
          g.activeTabId === tabId
            ? tabIds[Math.min(source.tabIds.indexOf(tabId), tabIds.length - 1)] ??
              null
            : g.activeTabId;
        return { ...g, tabIds, activeTabId };
      }
      if (g.id === target.id) {
        const without = g.tabIds.filter((id) => id !== tabId);
        const clamped = Math.max(0, Math.min(index, without.length));
        without.splice(clamped, 0, tabId);
        return { ...g, tabIds: without, activeTabId: tabId };
      }
      return g;
    });

    set({ tabs: s.tabs, groups, activeGroupId: target.id });
  },

  split(orientation) {
    const s = get();
    if (s.groups.length >= 4) return null; // sane cap
    const activeGroup = s.groups.find((g) => g.id === s.activeGroupId) ?? s.groups[0];
    const activeDocTab = activeGroup.activeTabId
      ? s.tabs[activeGroup.activeTabId]
      : null;

    const newGroup: GroupState = { id: uid("group"), tabIds: [], activeTabId: null };
    // Seed the new group with a second view of the active document so the
    // user immediately gets side-by-side (spec: multiple views, synced).
    if (activeDocTab) {
      const view: TabState = { id: uid("tab"), docId: activeDocTab.docId };
      newGroup.tabIds = [view.id];
      newGroup.activeTabId = view.id;
      set({ tabs: { ...s.tabs, [view.id]: view } });
    }

    const idx = s.groups.indexOf(activeGroup);
    const groups = [...s.groups];
    groups.splice(idx + 1, 0, newGroup);
    set({
      groups,
      orientation,
      activeGroupId: newGroup.id,
      sizes: normalizeSizes(groups),
    });
    return newGroup.id;
  },

  closeGroup(groupId) {
    const s = get();
    if (s.groups.length <= 1) return;
    const closing = s.groups.find((g) => g.id === groupId);
    if (!closing) return;
    const remaining = s.groups.filter((g) => g.id !== groupId);
    // Orphan tabs move to the first remaining group (never lose documents).
    const receiver = remaining[0];
    const movedActive = closing.activeTabId;
    const receiverUpdated: GroupState = {
      ...receiver,
      tabIds: [...receiver.tabIds, ...closing.tabIds],
      activeTabId: receiver.activeTabId ?? movedActive ?? null,
    };
    const groups = remaining.map((g) =>
      g.id === receiver.id ? receiverUpdated : g,
    );
    set({
      groups,
      activeGroupId: groups.some((g) => g.id === s.activeGroupId)
        ? s.activeGroupId
        : groups[0].id,
      sizes: normalizeSizes(groups),
    });
  },

  setSizes(sizes) {
    set({ sizes });
  },

  setOrientation(orientation) {
    set({ orientation });
  },

  nextTab(delta) {
    const s = get();
    const g = s.groups.find((x) => x.id === s.activeGroupId);
    if (!g || g.tabIds.length < 2 || !g.activeTabId) return;
    const i = g.tabIds.indexOf(g.activeTabId);
    const next = g.tabIds[(i + delta + g.tabIds.length) % g.tabIds.length];
    get().focusTab(next);
  },
}));
