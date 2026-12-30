import { useWorkspace } from "../store/workspace";
import { useDocuments } from "../store/documents";
import type { GroupState } from "../types";
import { TabBar } from "./TabBar";
import { EditorPane } from "./EditorPane";
import { MermaidEditor } from "./MermaidEditor";
import { EmptyState } from "./EmptyState";

interface Props {
  group: GroupState;
}

export function GroupView({ group }: Props) {
  const tabIds = useWorkspace((s) => s.groups.find((g) => g.id === group.id)?.tabIds ?? []);
  const activeTabId = useWorkspace((s) => s.groups.find((g) => g.id === group.id)?.activeTabId ?? null);
  const activeGroupId = useWorkspace((s) => s.activeGroupId);
  const isActive = group.id === activeGroupId;

  return (
    <div
      className={`group${isActive ? "" : " group-inactive"}`}
      data-group={group.id}
      onPointerDownCapture={() => {
        if (!isActive) useWorkspace.getState().activateGroup(group.id);
      }}
    >
      <TabBar groupId={group.id} tabIds={tabIds} activeTabId={activeTabId} />
      <div className="panes">
        {tabIds.length === 0 && <EmptyState />}
        {tabIds.map((tabId) => {
          const tab = useWorkspace.getState().tabs[tabId];
          if (!tab) return null;
          return (
            <TabEditor
              key={tabId}
              tabId={tabId}
              docId={tab.docId}
              visible={activeTabId === tabId}
              active={isActive && activeTabId === tabId}
            />
          );
        })}
      </div>
    </div>
  );
}

/** Route a tab to the editor registered for its document format. */
function TabEditor({
  tabId,
  docId,
  visible,
  active,
}: {
  tabId: string;
  docId: string;
  visible: boolean;
  active: boolean;
}) {
  const formatId = useDocuments((s) => s.docs[docId]?.formatId ?? "excalidraw");
  if (formatId === "mermaid") {
    return <MermaidEditor tabId={tabId} docId={docId} visible={visible} active={active} />;
  }
  return <EditorPane tabId={tabId} docId={docId} visible={visible} active={active} />;
}
