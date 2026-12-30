import { useMemo } from "react";
import { useDocuments } from "../store/documents";
import { editableTabForDoc, useWorkspace } from "../store/workspace";
import { useInspector } from "../store/inspector";
import { CANVAS_COLORS, setCanvasBackground } from "../lib/canvasPalette";
import { topicMeta } from "../mindmap/types";
import { getMapMeta } from "../mindmap/commands";

/**
 * Right-hand utility inspector (DESIGN-SYSTEM §6.6): document info +
 * selection info for the active pane. Flat label/value rows, no cards.
 */
export function Inspector() {
  const visible = useInspector((s) => s.visible);
  const activeGroupId = useWorkspace((s) => s.activeGroupId);
  const group = useWorkspace((s) =>
    s.groups.find((g) => g.id === activeGroupId),
  );
  const tabs = useWorkspace((s) => s.tabs);
  const activeTabId = group?.activeTabId ?? null;
  const docId = activeTabId ? tabs[activeTabId]?.docId : null;
  const readOnly = !!docId && editableTabForDoc(tabs, docId) !== activeTabId;
  const doc = useDocuments((s) => (docId ? s.docs[docId] : undefined));
  const selection = useInspector((s) =>
    activeTabId ? s.selections[activeTabId] : undefined,
  );

  // Mind map info for the selected topic (via the live pane API + selection)
  const mindInfo = useMemo(() => {
    if (!doc || !selection || selection.ids.length === 0) return null;
    const idSet = new Set(selection.ids);
    let rectId: string | null = null;
    for (const el of doc.elements) {
      if (el.type === "text" && el.containerId && idSet.has(el.id)) {
        rectId = el.containerId;
        break;
      }
      if (idSet.has(el.id)) {
        rectId = el.id;
        break;
      }
    }
    if (!rectId) return null;
    const rect = doc.elements.find((e) => e.id === rectId);
    const meta = rect ? topicMeta(rect) : null;
    if (!rect || !meta) return null;
    const link = (rect as { link?: string | null }).link ?? null;
    return { meta, mapMeta: getMapMeta(doc.elements, meta.mapId), link };
  }, [doc, selection]);

  const selected = useMemo(() => {
    if (!doc || !selection?.ids.length) return [];
    const ids = new Set(selection.ids);
    return doc.elements.filter((e) => ids.has(e.id));
  }, [doc, selection]);

  const bounds = useMemo(() => {
    if (!selected.length) return null;
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const e of selected) {
      minX = Math.min(minX, e.x);
      minY = Math.min(minY, e.y);
      maxX = Math.max(maxX, e.x + e.width);
      maxY = Math.max(maxY, e.y + e.height);
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }, [selected]);

  if (!visible) return null;

  const types = [...new Set(selected.map((e) => e.type))];

  return (
    <aside className="inspector" data-testid="inspector" aria-label="Inspector">
      <div className="inspector-header">Inspector</div>

      <section className="inspector-section">
        <div className="inspector-section-title">Document</div>
        {doc ? (
          <>
            <Row label="Name" value={doc.name} />
            <Row label="Path" value={doc.path} truncate title={doc.path} />
            <Row label="Elements" value={String(doc.elements.length)} />
            <Row
              label="Status"
              value={doc.dirty ? "Unsaved changes" : "Saved"}
              valueClass={doc.dirty ? "inspector-warn" : undefined}
            />
            {doc.externalModified && (
              <Row label="Disk" value="Modified externally" valueClass="inspector-warn" />
            )}
          </>
        ) : (
          <Row label="Name" value="No document" />
        )}
      </section>

      {doc && activeTabId && doc.formatId === "excalidraw" && (
        <section className="inspector-section">
          <div className="inspector-section-title">Canvas background</div>
          <div className="canvas-bg-row" role="radiogroup" aria-label="Canvas background">
            {CANVAS_COLORS.map((c) => {
              const active =
                (doc.appState.viewBackgroundColor ?? "#ffffff").toLowerCase() ===
                c.toLowerCase();
              return (
                <button
                  key={c}
                  role="radio"
                  aria-checked={active}
                  aria-label={`Canvas background ${c}`}
                  title={c}
                  disabled={readOnly}
                  className={`canvas-bg-swatch${active ? " active" : ""}`}
                  style={{ background: c }}
                  onClick={() => setCanvasBackground(activeTabId, doc.id, c)}
                />
              );
            })}
          </div>
        </section>
      )}

      {mindInfo && (
        <section className="inspector-section" data-testid="mindmap-section">
          <div className="inspector-section-title">Mind map</div>
          <Row
            label="Direction"
            value={
              (
                {
                  right: "Right",
                  left: "Left",
                  bilateral: "Bilateral",
                  top: "Top-Down",
                  bottom: "Bottom-Up",
                } as Record<string, string>
              )[mindInfo.mapMeta.direction] ?? mindInfo.mapMeta.direction
            }
          />
          <Row
            label="Layout"
            value={mindInfo.mapMeta.strategy === "tree" ? "Tree" : "Layered (ELK)"}
          />
          <Row label="Depth" value={String(mindInfo.meta.depth)} />
          <Row
            label="State"
            value={mindInfo.meta.collapsed ? "Collapsed" : "Expanded"}
          />
          {mindInfo.meta.branchColor && (
            <Row
              label="Branch"
              value={mindInfo.meta.branchColor}
              swatch={mindInfo.meta.branchColor}
            />
          )}
          {mindInfo.meta.icon && <Row label="Icon" value={mindInfo.meta.icon} />}
          {mindInfo.meta.note && <Row label="Note" value={mindInfo.meta.note} />}
          {mindInfo.link && <Row label="Link" value={mindInfo.link} truncate />}
          {mindInfo.meta.attachment && (
            <Row
              label="Attachment"
              value={mindInfo.meta.attachment.name}
              truncate
              title={mindInfo.meta.attachment.url ?? mindInfo.meta.attachment.name}
            />
          )}
        </section>
      )}

      <section className="inspector-section">
        <div className="inspector-section-title">Selection</div>
        {selected.length > 0 ? (
          <>
            <Row
              label="Objects"
              value={`${selected.length} × ${types.join(", ")}`}
            />
            {bounds && (
              <>
                <Row
                  label="Position"
                  value={`${Math.round(bounds.x)}, ${Math.round(bounds.y)}`}
                />
                <Row
                  label="Size"
                  value={`${Math.round(bounds.w)} × ${Math.round(bounds.h)}`}
                />
              </>
            )}
            {selected[0].strokeColor && (
              <Row
                label="Stroke"
                value={selected[0].strokeColor}
                swatch={selected[0].strokeColor}
              />
            )}
            {selected[0].backgroundColor && (
              <Row
                label="Fill"
                value={selected[0].backgroundColor}
                swatch={selected[0].backgroundColor}
              />
            )}
          </>
        ) : (
          <Row label="Objects" value="Nothing selected" />
        )}
      </section>

      {selection?.zoom != null && (
        <section className="inspector-section">
          <div className="inspector-section-title">View</div>
          <Row label="Zoom" value={`${Math.round(selection.zoom * 100)}%`} />
        </section>
      )}
    </aside>
  );
}

function Row({
  label,
  value,
  truncate,
  title,
  swatch,
  valueClass,
}: {
  label: string;
  value: string;
  truncate?: boolean;
  title?: string;
  swatch?: string;
  valueClass?: string;
}) {
  return (
    <div className="inspector-row">
      <span className="inspector-label">{label}</span>
      <span
        className={`inspector-value${truncate ? " inspector-truncate" : ""}${valueClass ? ` ${valueClass}` : ""}`}
        title={title ?? value}
      >
        {swatch && (
          <span
            className="inspector-swatch"
            style={{ background: swatch }}
            aria-hidden
          />
        )}
        {value}
      </span>
    </div>
  );
}
