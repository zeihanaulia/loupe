import { useMemo } from "react";
import { useDocuments } from "../store/documents";
import { useWorkspace } from "../store/workspace";
import { useInspector } from "../store/inspector";
import { CANVAS_COLORS, setCanvasBackground } from "../lib/canvasPalette";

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
  const doc = useDocuments((s) => (docId ? s.docs[docId] : undefined));
  const selection = useInspector((s) =>
    activeTabId ? s.selections[activeTabId] : undefined,
  );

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

      {doc && activeTabId && (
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
                  className={`canvas-bg-swatch${active ? " active" : ""}`}
                  style={{ background: c }}
                  onClick={() => setCanvasBackground(activeTabId, doc.id, c)}
                />
              );
            })}
          </div>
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
