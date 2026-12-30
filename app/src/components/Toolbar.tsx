import { useEffect, useState } from "react";
import { useDocuments } from "../store/documents";
import { useWorkspace } from "../store/workspace";
import {
  closeActiveGroup,
  exportActive,
  openFileDialog,
  renameActiveDoc,
  saveActive,
  saveAsActive,
  splitActive,
} from "../lib/actions";
import {
  IconInspector,
  IconMagnifier,
  IconMore,
  IconOpen,
  IconSave,
  IconSidebar,
} from "./icons";
import { useInspector } from "../store/inspector";
import { useContextMenu } from "../store/contextMenu";

/**
 * Compact top application bar (shell parity, DESIGN-SYSTEM §6.2.1): icon-first
 * controls, editable document title, search focus, view toggles and an
 * overflow menu for secondary actions. Every control is functional; actions
 * that exist only in native menus are not duplicated as dead buttons.
 */
export function Toolbar({ shapesVisible, onToggleShapes }: { shapesVisible: boolean; onToggleShapes: () => void }) {
  const docId = useActiveDocId();
  const hasDoc = docId !== null;
  const formatId = useDocuments((s) => (docId ? s.docs[docId]?.formatId : undefined));
  const isScene = formatId === "excalidraw";
  const groupCount = useWorkspace((s) => s.groups.length);
  const inspectorVisible = useInspector((s) => s.visible);
  const doc = useDocuments((s) => (docId ? s.docs[docId] : undefined));

  function focusShapeSearch() {
    if (!shapesVisible) onToggleShapes();
    requestAnimationFrame(() =>
      document.getElementById("shapes-search-input")?.focus(),
    );
  }

  function openOverflow(event: React.MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    useContextMenu.getState().open(rect.left, rect.bottom + 4, [
      { id: "save-as", label: "Save As…", onClick: () => void saveAsActive() },
      { kind: "sep" },
      { id: "export-png", label: "Export PNG", disabled: !isScene, onClick: () => void exportActive("png") },
      { id: "export-svg", label: "Export SVG", disabled: !isScene, onClick: () => void exportActive("svg") },
      { kind: "sep" },
      { id: "split-h", label: "Split Side by Side", onClick: () => splitActive("horizontal") },
      { id: "split-v", label: "Split Stacked", onClick: () => splitActive("vertical") },
      ...(groupCount > 1
        ? [{ id: "merge", label: "Merge Groups", onClick: () => void closeActiveGroup() }]
        : []),
    ]);
  }

  return (
    <div className="toolbar" role="toolbar" aria-label="Main toolbar">
      <button
        className={`tool-button tb-icon${shapesVisible ? " active" : ""}`}
        aria-pressed={shapesVisible}
        onClick={onToggleShapes}
        title="Toggle Shapes sidebar"
      >
        <IconSidebar />
      </button>
      <button className="tool-button tb-icon" onClick={() => void openFileDialog()} title="Open… (⌘O)">
        <IconOpen />
      </button>
      <button className="tool-button tb-icon" disabled={!hasDoc} onClick={() => void saveActive()} title="Save (⌘S)">
        <IconSave />
      </button>
      <button
        className="tool-button tb-icon"
        onClick={focusShapeSearch}
        title="Search shapes"
        disabled={!shapesVisible}
      >
        <IconMagnifier />
      </button>

      <TitleInput name={doc?.name ?? ""} editable={!!doc?.path} />

      <div className="toolbar-spacer" />

      <button
        className={`tool-button tb-icon${inspectorVisible ? " active" : ""}`}
        aria-pressed={inspectorVisible}
        onClick={() => useInspector.getState().toggle()}
        title="Toggle Inspector (⇧⌘I)"
      >
        <IconInspector />
      </button>
      <button className="tool-button tb-icon" onClick={openOverflow} title="More actions" disabled={!hasDoc}>
        <IconMore />
      </button>
    </div>
  );
}

/** Editable document title: Enter/blur commits an in-place file rename. */
function TitleInput({ name, editable }: { name: string; editable: boolean }) {
  const [title, setTitle] = useState(name);
  useEffect(() => setTitle(name), [name]);

  function commit() {
    if (title !== name) {
      void renameActiveDoc(title).then((ok) => { if (!ok) setTitle(name); });
    }
  }

  return (
    <input
      className="tb-title"
      aria-label="Document title"
      value={title}
      disabled={!editable}
      spellCheck={false}
      title={editable ? "Rename document file" : "Unsaved document"}
      onChange={(event) => setTitle(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") (event.target as HTMLInputElement).blur();
        if (event.key === "Escape") setTitle(name);
      }}
      onBlur={commit}
    />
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
