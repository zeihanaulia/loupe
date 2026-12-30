import { useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { connectShapes, createConnectedShape, isConnectable, targetAtPoint, type ConnectDirection } from "../lib/quickConnect";

export interface ConnectAnchor {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function QuickConnect({ anchor, apiRef }: { anchor: ConnectAnchor | null; apiRef: RefObject<ExcalidrawImperativeAPI | null> }) {
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const layerRef = useRef<HTMLDivElement>(null);
  const chooserRef = useRef<HTMLDivElement>(null);
  const [direction, setDirection] = useState<ConnectDirection | null>(null);
  const [pickingTarget, setPickingTarget] = useState(false);
  const [error, setError] = useState("");
  const sourceId = anchor?.id;

  useEffect(() => {
    if (direction) chooserRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [direction, pickingTarget]);

  useEffect(() => {
    if (!direction) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setDirection(null);
        setPickingTarget(false);
        setError("");
      }
    };
    const onPointer = (event: globalThis.PointerEvent) => {
      const layer = layerRef.current;
      if (!layer) return;
      if (!pickingTarget) {
        if (!(event.target instanceof Node) || !layer.contains(event.target)) {
          setDirection(null);
          setError("");
        }
        return;
      }
      if (event.target instanceof Node && layer.contains(event.target)) return;
      const sourcePane = layer.closest(".pane");
      const targetPane = document.elementFromPoint(event.clientX, event.clientY)?.closest(".pane");
      if (!sourcePane || sourcePane !== targetPane || !sourceId) return;
      const api = apiRef.current;
      const target = api && targetAtPoint(api, sourceId, event.clientX, event.clientY);
      event.preventDefault();
      event.stopPropagation();
      if (api && target && connectShapes(api, sourceId, target)) {
        setDirection(null);
        setPickingTarget(false);
        setError("");
        sourcePane.querySelector<HTMLElement>(".excalidraw-container")?.focus();
      } else {
        setError("Choose another supported shape.");
      }
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer, true);
    };
  }, [apiRef, direction, pickingTarget, sourceId]);

  useEffect(() => {
    setDirection(null);
    setPickingTarget(false);
    setError("");
  }, [sourceId]);

  if (!anchor) return null;
  const directions: Array<{ direction: ConnectDirection; glyph: string; left: string; top: string }> = [
    { direction: "top", glyph: "↑", left: "50%", top: "0%" },
    { direction: "right", glyph: "→", left: "100%", top: "50%" },
    { direction: "bottom", glyph: "↓", left: "50%", top: "100%" },
    { direction: "left", glyph: "←", left: "0%", top: "50%" },
  ];
  const targets = pickingTarget
    ? apiRef.current?.getSceneElements().filter((element) => element.id !== anchor.id && isConnectable(element)) ?? []
    : [];

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId || !anchor) return;
    drag.current = null;
    if (!current.moved) return;
    suppressClick.current = true;
    setTimeout(() => { suppressClick.current = false; }, 0);
    const sourcePane = event.currentTarget.closest(".pane");
    const targetPane = document.elementFromPoint(event.clientX, event.clientY)?.closest(".pane");
    if (!sourcePane || targetPane !== sourcePane) return;
    const api = apiRef.current;
    const target = api && targetAtPoint(api, anchor.id, event.clientX, event.clientY);
    if (api && target) connectShapes(api, anchor.id, target);
  }

  return <div ref={layerRef} className="quick-connect-layer"><div className="quick-connect" style={{ left: anchor.x, top: anchor.y, width: anchor.width, height: anchor.height }}>
    {directions.map(({ direction, glyph, left, top }) => <button
      key={direction}
      type="button"
      className={`quick-connect-handle quick-connect-${direction}`}
      style={{ left, top }}
      aria-label={`Connect ${direction}`}
      title={`Drag to a shape, or click to choose what comes next`}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.stopPropagation();
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (current?.id === event.pointerId && Math.hypot(event.clientX - current.x, event.clientY - current.y) >= 6) current.moved = true;
      }}
      onPointerUp={endDrag}
      onPointerCancel={() => { drag.current = null; }}
      onClick={(event) => {
        event.stopPropagation();
        if (!suppressClick.current) {
          setDirection(direction);
          setPickingTarget(false);
          setError("");
        }
      }}
    >{glyph}</button>)}
  </div>
    {direction && <div
      ref={chooserRef}
      className="quick-connect-chooser"
      role={pickingTarget ? undefined : "dialog"}
      aria-label={pickingTarget ? undefined : "What comes next"}
      style={pickingTarget ? { left: "var(--space-2)", top: "var(--space-2)" } : {
        left: `clamp(var(--space-2), calc(${anchor.x + anchor.width}px + var(--space-4)), calc(100% - var(--shapes-sidebar-width) - var(--space-2)))`,
        top: `clamp(var(--space-2), ${anchor.y}px, calc(100% - var(--shapes-sidebar-width)))`,
      }}
    >
      {pickingTarget ? <>
        <p role="status">Select a shape to connect.</p>
        {error && <p role="alert">{error}</p>}
        <div className="quick-connect-targets" aria-label="Available target shapes">
          {targets.map((target) => <button key={target.id} type="button" onClick={(event) => {
            const api = apiRef.current;
            if (api && connectShapes(api, anchor.id, target.id)) {
              setDirection(null);
              setPickingTarget(false);
              setError("");
              event.currentTarget.closest(".pane")?.querySelector<HTMLElement>(".excalidraw-container")?.focus();
            } else {
              setError("Choose another supported shape.");
            }
          }}>{target.type} ({Math.round(target.x)}, {Math.round(target.y)})</button>)}
        </div>
        <button type="button" onClick={() => { setPickingTarget(false); setError(""); }}>Cancel</button>
      </> : <>
        <strong>What comes next</strong>
        <div className="quick-connect-options">
          {([
            ["Step", "▭", "rectangle"],
            ["Decision", "◇", "diamond"],
            ["End", "⬭", "rounded-rectangle"],
          ] as const).map(([name, glyph, type]) => <button key={type} type="button" onClick={(event) => {
            const api = apiRef.current;
            if (api && createConnectedShape(api, anchor.id, direction, type)) {
              setDirection(null);
              setError("");
              event.currentTarget.closest(".pane")?.querySelector<HTMLElement>(".excalidraw-container")?.focus();
            } else {
              setError("Not enough free space for a new shape in this direction.");
            }
          }}><span aria-hidden="true">{glyph}</span>{name}</button>)}
        </div>
        {error && <p role="alert">{error}</p>}
        <button type="button" className="quick-connect-existing" onClick={() => { setPickingTarget(true); setError(""); }}>Connect to shape</button>
      </>}
    </div>}
  </div>;
}
