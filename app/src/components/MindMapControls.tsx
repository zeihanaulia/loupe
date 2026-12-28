import { useEffect, useMemo, useRef, type RefObject } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { useDocuments } from "../store/documents";
import { useMindContext } from "../store/mindContext";
import { topicMeta } from "../mindmap/types";
import { addChild } from "../mindmap/commands";

interface Props {
  docId: string;
  active: boolean;
  apiRef: RefObject<ExcalidrawImperativeAPI | null>;
}

/**
 * The topic "+" button (DESIGN-SYSTEM §6.8): appears at the right edge of
 * the single selected topic and adds a child — the discoverable alternative
 * to right-click / Tab. Positioned every frame from the live pane transform
 * so it follows pan and zoom without re-rendering React.
 */
export function MindMapControls({ docId, active, apiRef }: Props) {
  const activeTopicId = useMindContext((s) => s.activeTopicId);
  const doc = useDocuments((s) => s.docs[docId]);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  // The "+" follows Loupe's active topic (mind context), not Excalidraw's
  // selection — see store/mindContext.ts for why.
  const rect = useMemo(() => {
    if (!doc || !activeTopicId) return null;
    const el = doc.elements.find(
      (e) => e.type === "rectangle" && topicMeta(e)?.topicId === activeTopicId,
    );
    if (!el) return null;
    return { x: el.x, y: el.y, w: el.width, h: el.height };
  }, [doc, activeTopicId]);

  const visible = active && rect !== null;

  useEffect(() => {
    if (!visible || !rect) return;
    let raf = 0;
    const place = () => {
      const btn = btnRef.current;
      const api = apiRef.current;
      if (btn && api) {
        const state = api.getAppState() as {
          scrollX: number;
          scrollY: number;
          zoom: { value: number };
        };
        const zoom = state.zoom?.value ?? 1;
        const x = (rect.x + rect.w + 8 + state.scrollX) * zoom;
        const y = (rect.y + rect.h / 2 + state.scrollY) * zoom - 11;
        btn.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      }
      raf = requestAnimationFrame(place);
    };
    raf = requestAnimationFrame(place);
    return () => cancelAnimationFrame(raf);
  }, [visible, rect, apiRef]);

  if (!visible) return null;

  return (
    <button
      ref={btnRef}
      className="mindmap-add"
      title="Add Child Topic (Tab)"
      aria-label="Add child topic"
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.stopPropagation();
        const api = apiRef.current;
        if (api) void addChild(api);
      }}
    >
      +
    </button>
  );
}
