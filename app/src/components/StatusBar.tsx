import { useDocuments } from "../store/documents";
import { useWorkspace } from "../store/workspace";

export function StatusBar() {
  const activeGroupId = useWorkspace((s) => s.activeGroupId);
  const group = useWorkspace((s) => s.groups.find((g) => g.id === activeGroupId));
  const tabs = useWorkspace((s) => s.tabs);
  const tab = group?.activeTabId ? tabs[group.activeTabId] : undefined;
  const doc = useDocuments((s) => (tab ? s.docs[tab.docId] : undefined));
  const groupCount = useWorkspace((s) => s.groups.length);

  if (!doc) {
    return (
      <div className="statusbar" role="status">
        <span className="statusbar-path">No document</span>
        <span className="statusbar-right">
          <span className="statusbar-badge">offline</span>
          <span className="statusbar-badge">unofficial</span>
        </span>
      </div>
    );
  }

  return (
    <div className="statusbar" role="status">
      <span className="statusbar-name">
        {doc.name}
        {doc.dirty ? " •" : ""}
      </span>
      {doc.externalModified && (
        <span className="statusbar-warn" title="File changed on disk">
          ⚠ modified on disk
        </span>
      )}
      <span className="statusbar-path" title={doc.path}>
        {doc.path}
      </span>
      <span className="statusbar-right">
        <span>{doc.elements.length} elements</span>
        {groupCount > 1 && <span>{groupCount} groups</span>}
        <span className="statusbar-badge">offline</span>
      </span>
    </div>
  );
}
