import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useContextMenu, type MenuEntry } from "../store/contextMenu";

const MENU_WIDTH = 224;
const ITEM_HEIGHT = 24;

/**
 * Contextual menu host (DESIGN-SYSTEM §6.5). One shared host renders
 * whatever tab/canvas requested; closes on outside click, Escape, blur,
 * or resize.
 */
export function ContextMenuHost() {
  const menu = useContextMenu((s) => s.current);
  const close = useContextMenu((s) => s.close);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest(".context-menu")) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const dismiss = () => close();
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", dismiss);
    window.addEventListener("blur", dismiss);
    return () => {
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("blur", dismiss);
    };
  }, [menu, close]);

  // Move keyboard focus into the menu for accessibility.
  useEffect(() => {
    if (menu) ref.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }, [menu]);

  if (!menu) return null;

  const height =
    menu.items.reduce((h, it) => h + (it.kind === "sep" ? 9 : ITEM_HEIGHT), 0) + 8;
  const x = Math.max(4, Math.min(menu.x, window.innerWidth - MENU_WIDTH - 6));
  const y = Math.max(4, Math.min(menu.y, window.innerHeight - height - 6));

  return createPortal(
    <div
      ref={ref}
      className="context-menu"
      style={{ left: x, top: y, width: MENU_WIDTH }}
      role="menu"
    >
      {menu.items.map((entry, i) =>
        entry.kind === "sep" ? (
          <div key={i} className="context-menu-sep" role="separator" />
        ) : (
          <button
            key={i}
            role="menuitem"
            data-menu-id={entry.id}
            className="context-menu-item"
            disabled={entry.disabled}
            onClick={() => {
              close();
              entry.onClick();
            }}
          >
            <span>{entry.label}</span>
            {entry.shortcut && (
              <span className="context-menu-shortcut">{entry.shortcut}</span>
            )}
          </button>
        ),
      )}
    </div>,
    document.body,
  );
}

export type { MenuEntry };
