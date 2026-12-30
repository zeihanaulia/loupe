import { useMemo } from "react";
import { useDocuments } from "../store/documents";
import { editableTabForDoc, useWorkspace } from "../store/workspace";
import { useInspector } from "../store/inspector";
import { CANVAS_COLORS, setCanvasBackground } from "../lib/canvasPalette";
import { topicMeta } from "../mindmap/types";
import { getMapMeta } from "../mindmap/commands";
import { applyPageState, applySelectionStyle } from "../lib/actions";

/**
 * Right-hand contextual inspector (DESIGN-SYSTEM §6.6, shell parity):
 * page-level properties when nothing is selected, functional style
 * properties when a shape/connector is selected. Every visible control
 * updates the scene through the Excalidraw API of the active pane; controls
 * that cannot affect the current selection are not rendered.
 */

const TRANSPARENT = "transparent";
// Stroke/fill palette: Loupe's canvas colors plus Excalidraw's default ink.
const STYLE_COLORS = ["#1e1e1e", ...CANVAS_COLORS] as const;
const WIDTH_STEPS = [
  { label: "S", value: 1 },
  { label: "M", value: 2 },
  { label: "L", value: 4 },
];
const OPACITY_STEPS = [100, 75, 50, 25];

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
  const first = selected[0] as
    | (typeof selected[number] & {
        backgroundColor?: string;
        strokeColor?: string;
        strokeWidth?: number;
        opacity?: number;
        strokeStyle?: string;
        startArrowhead?: string | null;
        endArrowhead?: string | null;
      })
    | undefined;
  const isScene = doc?.formatId === "excalidraw";
  const single = selected.length === 1 ? selected[0] : null;
  const stylable = selected.length > 0 && isScene && !readOnly && first?.strokeColor !== undefined;
  const isLinear = single?.type === "line" || single?.type === "arrow";
  const sizeEditable = !!single && !isLinear && single.type !== "text";

  const style = (patch: Parameters<typeof applySelectionStyle>[1]) => {
    if (activeTabId) applySelectionStyle(activeTabId, patch);
  };

  return (
    <aside className="inspector" data-testid="inspector" aria-label="Inspector">
      <div className="inspector-header">
        <span>Inspector</span>
        <span className="inspector-status">
          {selected.length > 0 ? `${selected.length} selected` : "Nothing selected"}
        </span>
      </div>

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

      {doc && activeTabId && isScene && selected.length === 0 && (
        <section className="inspector-section" aria-label="Page properties">
          <div className="inspector-section-title">Page</div>
          <Row label="Nothing selected" value="Default style applies" />
          <label className="inspector-toggle-row">
            <span>Grid</span>
            <input
              type="checkbox"
              role="switch"
              aria-label="Show grid"
              checked={!!doc.appState.gridModeEnabled}
              disabled={readOnly}
              onChange={(event) =>
                applyPageState(activeTabId, {
                  gridModeEnabled: event.target.checked,
                  gridSize: event.target.checked ? doc.appState.gridSize ?? 20 : doc.appState.gridSize,
                })
              }
            />
          </label>
          {(doc.appState.gridModeEnabled ?? false) && (
            <label className="inspector-toggle-row">
              <span>Grid size</span>
              <select
                aria-label="Grid size"
                disabled={readOnly}
                value={doc.appState.gridSize ?? 20}
                onChange={(event) =>
                  applyPageState(activeTabId, { gridSize: Number(event.target.value) })
                }
              >
                <option value={10}>Small</option>
                <option value={20}>Medium</option>
                <option value={40}>Large</option>
              </select>
            </label>
          )}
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
            {stylable && (
              <div className="inspector-style-grid">
                <span className="inspector-style-label">Fill</span>
                <div className="canvas-bg-row" role="radiogroup" aria-label="Fill color">
                  <button
                    role="radio"
                    aria-checked={(first?.backgroundColor ?? "transparent") === TRANSPARENT}
                    aria-label="Fill transparent"
                    title="Transparent"
                    className={`canvas-bg-swatch${(first?.backgroundColor ?? TRANSPARENT) === TRANSPARENT ? " active" : ""}`}
                    onClick={() => style({ backgroundColor: TRANSPARENT })}
                  >
                    <span className="swatch-none" aria-hidden="true" />
                  </button>
                  {STYLE_COLORS.map((c) => (
                    <button
                      key={c}
                      role="radio"
                      aria-checked={(first?.backgroundColor ?? "").toLowerCase() === c}
                      aria-label={`Fill ${c}`}
                      title={c}
                      className={`canvas-bg-swatch${(first?.backgroundColor ?? "").toLowerCase() === c ? " active" : ""}`}
                      style={{ background: c }}
                      onClick={() => style({ backgroundColor: c })}
                    />
                  ))}
                </div>

                <span className="inspector-style-label">Stroke</span>
                <div className="canvas-bg-row" role="radiogroup" aria-label="Stroke color">
                  {STYLE_COLORS.map((c) => (
                    <button
                      key={c}
                      role="radio"
                      aria-checked={(first?.strokeColor ?? "").toLowerCase() === c}
                      aria-label={`Stroke ${c}`}
                      title={c}
                      className={`canvas-bg-swatch${(first?.strokeColor ?? "").toLowerCase() === c ? " active" : ""}`}
                      style={{ background: c }}
                      onClick={() => style({ strokeColor: c })}
                    />
                  ))}
                </div>

                <span className="inspector-style-label">Width</span>
                <div className="inspector-segments" role="radiogroup" aria-label="Stroke width">
                  {WIDTH_STEPS.map((step) => (
                    <button
                      key={step.label}
                      role="radio"
                      aria-checked={(first?.strokeWidth ?? 2) === step.value}
                      aria-label={`Stroke width ${step.label}`}
                      className={`segment${(first?.strokeWidth ?? 2) === step.value ? " active" : ""}`}
                      onClick={() => style({ strokeWidth: step.value })}
                    >
                      {step.label}
                    </button>
                  ))}
                </div>

                <span className="inspector-style-label">Opacity</span>
                <div className="inspector-segments" role="radiogroup" aria-label="Opacity">
                  {OPACITY_STEPS.map((value) => (
                    <button
                      key={value}
                      role="radio"
                      aria-checked={(first?.opacity ?? 100) === value}
                      aria-label={`Opacity ${value}%`}
                      className={`segment${(first?.opacity ?? 100) === value ? " active" : ""}`}
                      onClick={() => style({ opacity: value })}
                    >
                      {value}
                    </button>
                  ))}
                </div>

                {isLinear && (
                  <>
                    <span className="inspector-style-label">Style</span>
                    <div className="inspector-segments" role="radiogroup" aria-label="Line style">
                      {(["solid", "dashed"] as const).map((value) => (
                        <button
                          key={value}
                          role="radio"
                          aria-checked={(first?.strokeStyle ?? "solid") === value}
                          aria-label={`Line style ${value}`}
                          className={`segment${(first?.strokeStyle ?? "solid") === value ? " active" : ""}`}
                          onClick={() => style({ strokeStyle: value })}
                        >
                          {value === "solid" ? "Solid" : "Dashed"}
                        </button>
                      ))}
                    </div>
                    <span className="inspector-style-label">Start arrow</span>
                    <div className="inspector-segments" role="radiogroup" aria-label="Start arrowhead">
                      {(["none", "arrow"] as const).map((value) => (
                        <button
                          key={value}
                          role="radio"
                          aria-checked={(first?.startArrowhead ?? "none") === value}
                          aria-label={`Start arrowhead ${value}`}
                          className={`segment${(first?.startArrowhead ?? "none") === value ? " active" : ""}`}
                          onClick={() => style({ startArrowhead: value })}
                        >
                          {value === "none" ? "None" : "Arrow"}
                        </button>
                      ))}
                    </div>
                    <span className="inspector-style-label">End arrow</span>
                    <div className="inspector-segments" role="radiogroup" aria-label="End arrowhead">
                      {(["none", "arrow"] as const).map((value) => (
                        <button
                          key={value}
                          role="radio"
                          aria-checked={(first?.endArrowhead ?? "none") === value}
                          aria-label={`End arrowhead ${value}`}
                          className={`segment${(first?.endArrowhead ?? "none") === value ? " active" : ""}`}
                          onClick={() => style({ endArrowhead: value })}
                        >
                          {value === "none" ? "None" : "Arrow"}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {sizeEditable && (
                  <>
                    <span className="inspector-style-label">Width</span>
                    <input
                      className="inspector-number"
                      type="number"
                      aria-label="Shape width"
                      min={1}
                      value={Math.round(single!.width)}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        if (Number.isFinite(value) && value > 0) style({ width: value });
                      }}
                    />
                    <span className="inspector-style-label">Height</span>
                    <input
                      className="inspector-number"
                      type="number"
                      aria-label="Shape height"
                      min={1}
                      value={Math.round(single!.height)}
                      onChange={(event) => {
                        const value = Number(event.target.value);
                        if (Number.isFinite(value) && value > 0) style({ height: value });
                      }}
                    />
                  </>
                )}
              </div>
            )}
            {first && !stylable && first.strokeColor && (
              <Row label="Stroke" value={first.strokeColor} swatch={first.strokeColor} />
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
      <span className={`inspector-value${valueClass ? ` ${valueClass}` : ""}`} title={title}>
        {swatch && <span className="swatch" style={{ background: swatch }} />}
        <span className={truncate ? "inspector-truncate" : undefined}>{value}</span>
      </span>
    </div>
  );
}
