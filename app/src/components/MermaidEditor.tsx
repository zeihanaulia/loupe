import { useEffect, useState } from "react";
import { useDocuments } from "../store/documents";
import { editableTabForDoc, useWorkspace } from "../store/workspace";
import { parseLinearFlowchart } from "../lib/mermaidPreview";

interface Props {
  tabId: string;
  docId: string;
  visible: boolean;
  active: boolean;
}

/**
 * Second engine: native Mermaid source (.mmd or .mermaid). The text area is the editor —
 * with an optional limited preview. Edits go through the shared
 * document store (debounced commit, drafts, conflict checks); secondary views
 * are read-only like Excalidraw's.
 */
export function MermaidEditor({ tabId, docId, visible }: Props) {
  const viewId = `view_${tabId}`;
  const doc = useDocuments((s) => s.docs[docId]);
  const editable = useWorkspace((s) => editableTabForDoc(s.tabs, docId) === tabId);
  // Local buffer so keystrokes are immediate; the store commits on debounce.
  const [draft, setDraft] = useState(doc?.json ?? "");
  const [previewOpen, setPreviewOpen] = useState(false);
  const dataVersion = doc?.dataVersion ?? 0;
  const originViewId = doc?.originViewId ?? null;
  const stored = doc?.json ?? "";

  // Adopt document content coming from elsewhere (reload, another view,
  // initial load) but never overwrite what this view is currently typing.
  useEffect(() => {
    if (originViewId !== viewId) setDraft(stored);
  }, [dataVersion, originViewId, stored, viewId]);

  if (!doc) return null;

  let preview: ReturnType<typeof parseLinearFlowchart> | null = null;
  if (previewOpen) {
    try { preview = parseLinearFlowchart(draft); } catch { /* Unsupported source stays editable. */ }
  }

  return (
    <div
      className={`pane mermaid-pane${visible ? " active" : ""}`}
      data-tab={tabId}
      data-engine="mermaid"
      data-readonly={!editable}
    >
      <label className="mermaid-label" htmlFor={`mermaid-${tabId}`}>
        Mermaid source{editable ? "" : " — Read only"}
      </label>
      <textarea
        id={`mermaid-${tabId}`}
        className="mermaid-source"
        aria-label="Mermaid source"
        value={draft}
        readOnly={!editable}
        spellCheck={false}
        onChange={(event) => {
          const value = event.target.value;
          setDraft(value);
          useDocuments.getState().applyText(docId, value, viewId);
        }}
      />
      <div>
        <button className="tool-button" aria-expanded={previewOpen} onClick={() => setPreviewOpen(!previewOpen)}>
          {previewOpen ? "Hide preview" : "Show preview"}
        </button>
      </div>
      {previewOpen && (
        <section className="mermaid-preview" aria-label="Mermaid preview">
          <p>Limited preview: linear flowcharts with TD, TB, BT, LR or RL direction and plain labels only.</p>
          {preview ? (
            <div className={`mermaid-preview-chain direction-${preview.direction.toLowerCase()}`} role="img"
              aria-label={`Flowchart: ${preview.nodes.join(" → ")}`}>
              {preview.nodes.map((node, index) => (
                <div className="mermaid-preview-step" key={index}>
                  {index > 0 && <span aria-hidden="true">{{ TD: "↓", BT: "↑", LR: "→", RL: "←" }[preview.direction]}</span>}
                  <span className="mermaid-preview-node">{node}</span>
                </div>
              ))}
            </div>
          ) : <p role="status">Preview unavailable for this syntax. Source remains unchanged.</p>}
        </section>
      )}
    </div>
  );
}
