import { useDocuments } from "../store/documents";
import { useWorkspace } from "../store/workspace";
import {
  closeActiveGroup,
  exportActive,
  openFileDialog,
  saveActive,
  saveAsActive,
  splitActive,
} from "../lib/actions";
import {
  IconImage,
  IconInspector,
  IconMerge,
  IconOpen,
  IconSave,
  IconSaveAs,
  IconSplitH,
  IconSplitV,
  IconSvg,
} from "./icons";
import { useInspector } from "../store/inspector";

export function Toolbar({ shapesVisible, onToggleShapes }: { shapesVisible: boolean; onToggleShapes: () => void }) {
  const docId = useActiveDocId();
  const hasDoc = docId !== null;
  const formatId = useDocuments((s) => (docId ? s.docs[docId]?.formatId : undefined));
  const isScene = formatId === "excalidraw";
  const groupCount = useWorkspace((s) => s.groups.length);
  const inspectorVisible = useInspector((s) => s.visible);

  return (
    <div className="toolbar" role="toolbar" aria-label="Main toolbar">
      <div className="toolbar-group">
        <button
          className="tool-button primary"
          onClick={() => void openFileDialog()}
          title="Open… (⌘O)"
        >
          <IconOpen />
          Open
        </button>
        <button
          className="tool-button"
          disabled={!hasDoc}
          onClick={() => void saveActive()}
          title="Save (⌘S)"
        >
          <IconSave />
          Save
        </button>
        <button
          className="tool-button"
          disabled={!hasDoc}
          onClick={() => void saveAsActive()}
          title="Save As… (⇧⌘S)"
        >
          <IconSaveAs />
          Save As
        </button>
      </div>

      <div className="toolbar-separator" />

      <div className="toolbar-group">
        <button className="tool-button" aria-pressed={shapesVisible} onClick={onToggleShapes}>Shapes</button>
        <button
          className="tool-button"
          onClick={() => splitActive("horizontal")}
          title="Split Editor Side by Side (⌘\)"
        >
          <IconSplitH />
          Split
        </button>
        <button
          className="tool-button"
          onClick={() => splitActive("vertical")}
          title="Split Editor Stacked (⇧⌘\)"
        >
          <IconSplitV />
          Stack
        </button>
        {groupCount > 1 && (
          <button
            className="tool-button"
            onClick={closeActiveGroup}
            title="Close Editor Group"
          >
            <IconMerge />
            Merge
          </button>
        )}
      </div>

      <div className="toolbar-separator" />

      <div className="toolbar-group">
        <button
          className="tool-button"
          disabled={!isScene}
          onClick={() => void exportActive("png")}
          title="Export PNG"
        >
          <IconImage />
          PNG
        </button>
        <button
          className="tool-button"
          disabled={!isScene}
          onClick={() => void exportActive("svg")}
          title="Export SVG"
        >
          <IconSvg />
          SVG
        </button>
      </div>

      <div className="toolbar-spacer" />

      <div className="toolbar-group">
        <button
          className="tool-button"
          aria-pressed={inspectorVisible}
          onClick={() => useInspector.getState().toggle()}
          title="Toggle Inspector (⇧⌘I)"
        >
          <IconInspector />
          Inspector
        </button>
      </div>
    </div>
  );
}

function useActiveDocId(): string | null {
  const activeGroupId = useWorkspace((s) => s.activeGroupId);
  const group = useWorkspace((s) => s.groups.find((g) => g.id === activeGroupId));
  const tabs = useWorkspace((s) => s.tabs);
  const docId = group?.activeTabId ? tabs[group.activeTabId]?.docId ?? null : null;
  useDocuments((s) => (docId ? !!s.docs[docId] : false)); // subscribe to doc changes
  return docId;
}
