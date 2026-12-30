import { useDroppable } from "@dnd-kit/core";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { editableTabForDoc, useWorkspace } from "../store/workspace";
import { useDocuments } from "../store/documents";
import { closeTabById, closeOtherTabs, revealInFinder } from "../lib/actions";
import { useContextMenu } from "../store/contextMenu";
import { IconClose } from "./icons";

interface TabProps {
  tabId: string;
  active: boolean;
  groupId: string;
}

function Tab({ tabId, active, groupId }: TabProps) {
  const tab = useWorkspace((s) => s.tabs[tabId]);
  const readOnly = useWorkspace((s) => tab ? editableTabForDoc(s.tabs, tab.docId) !== tabId : false);
  const doc = useDocuments((s) => (tab ? s.docs[tab.docId] : undefined));
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: tabId });

  if (!tab || !doc) return null;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`tab${active ? " active" : ""}${isDragging ? " tab-dragging" : ""}`}
      onClick={() => useWorkspace.getState().focusTab(tabId)}
      onAuxClick={(e) => {
        if (e.button === 1) void closeTabById(tabId); // middle-click close
      }}
      onContextMenu={(e) => {
        // Tab contextual menu (DESIGN-SYSTEM §6.5).
        e.preventDefault();
        e.stopPropagation();
        const ws = useWorkspace.getState();
        const groupCount = ws.groups.length;
        const groupTabs = ws.groups.find((g) => g.id === groupId)?.tabIds.length ?? 0;
        useContextMenu.getState().open(e.clientX, e.clientY, [
          {
            id: "split-right",
            label: "Split Right",
            disabled: groupCount >= 4,
            onClick: () => {
              useWorkspace.getState().focusTab(tabId);
              useWorkspace.getState().split("horizontal");
            },
          },
          {
            id: "split-down",
            label: "Split Down",
            disabled: groupCount >= 4,
            onClick: () => {
              useWorkspace.getState().focusTab(tabId);
              useWorkspace.getState().split("vertical");
            },
          },
          { kind: "sep" },
          {
            id: "close",
            label: "Close",
            shortcut: "⌘W",
            onClick: () => void closeTabById(tabId),
          },
          {
            id: "close-others",
            label: "Close Others",
            disabled: groupTabs < 2,
            onClick: () => void closeOtherTabs(groupId, tabId),
          },
          {
            id: "close-group",
            label: "Close Editor Group",
            disabled: groupCount < 2,
            onClick: () => useWorkspace.getState().closeGroup(groupId),
          },
          { kind: "sep" },
          {
            id: "reveal",
            label: "Reveal in Finder",
            onClick: () => void revealInFinder(doc.path),
          },
        ]);
      }}
      title={doc.path}
      {...attributes}
      role="tab"
      aria-selected={active}
      {...listeners}
    >
      <span className="tab-label">{doc.name}</span>
      {readOnly && <span aria-label="Read-only view"> (Read only)</span>}
      {doc.dirty && <span className="tab-dirty" title="Unsaved changes" />}
      <button
        className="tab-close"
        aria-label={`Close ${doc.name}`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          void closeTabById(tabId);
        }}
      >
        <IconClose />
      </button>
    </div>
  );
}

interface TabBarProps {
  groupId: string;
  tabIds: string[];
  activeTabId: string | null;
}

export function TabBar({ groupId, tabIds, activeTabId }: TabBarProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `bar:${groupId}` });

  return (
    <div
      ref={setNodeRef}
      className={`tabbar${isOver ? " drop-target" : ""}`}
      role="tablist"
      data-group={groupId}
    >
      {tabIds.map((id) => (
        <Tab key={id} tabId={id} active={id === activeTabId} groupId={groupId} />
      ))}
      {tabIds.length === 0 && <div className="tabbar-empty-drop" />}
    </div>
  );
}
