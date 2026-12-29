import { useWorkspace } from "../store/workspace";
import type { GroupState } from "../types";
import { TabBar } from "./TabBar";
import { EditorPane } from "./EditorPane";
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
      onMouseDown={() => {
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
            <EditorPane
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
