import { useRef, type PointerEvent, type RefObject } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { connectShapes, isConnectable, targetAtPoint, type ConnectDirection } from "../lib/quickConnect";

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
  if (!anchor) return null;
  const directions: Array<{ direction: ConnectDirection; glyph: string; left: string; top: string }> = [
    { direction: "top", glyph: "↑", left: "50%", top: "0%" },
    { direction: "right", glyph: "→", left: "100%", top: "50%" },
    { direction: "bottom", glyph: "↓", left: "50%", top: "100%" },
    { direction: "left", glyph: "←", left: "0%", top: "50%" },
  ];

  function connectNearest(direction: ConnectDirection) {
    const api = apiRef.current;
    if (!api || !anchor) return;
    const elements = api.getSceneElements();
    const source = elements.find((element) => element.id === anchor.id);
    if (!source || !isConnectable(source)) return;
    const x = source.x + source.width / 2;
    const y = source.y + source.height / 2;
    const target = elements.filter((element) => element.id !== source.id && isConnectable(element))
      .map((element) => ({ element, dx: element.x + element.width / 2 - x, dy: element.y + element.height / 2 - y }))
      .filter(({ dx, dy }) => direction === "right" ? dx > 0 && Math.abs(dx) >= Math.abs(dy)
        : direction === "left" ? dx < 0 && Math.abs(dx) >= Math.abs(dy)
        : direction === "bottom" ? dy > 0 && Math.abs(dy) >= Math.abs(dx)
        : dy < 0 && Math.abs(dy) >= Math.abs(dx))
      .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))[0];
    return !!target && connectShapes(api, source.id, target.element.id);
  }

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

  return <div className="quick-connect-layer"><div className="quick-connect" style={{ left: anchor.x, top: anchor.y, width: anchor.width, height: anchor.height }}>
    {directions.map(({ direction, glyph, left, top }) => <button
      key={direction}
      type="button"
      className={`quick-connect-handle quick-connect-${direction}`}
      style={{ left, top }}
      aria-label={`Connect ${direction}`}
      title={`Drag to a shape, or click to connect ${direction}`}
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
        if (!suppressClick.current && connectNearest(direction)) {
          event.currentTarget.closest(".pane")?.querySelector<HTMLElement>(".excalidraw-container")?.focus();
        }
      }}
    >{glyph}</button>)}
  </div></div>;
}
