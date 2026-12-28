import { create } from "zustand";

export interface MenuActionItem {
  kind?: "item";
  /** Stable id → `data-menu-id` (used by tests & menus). */
  id?: string;
  label: string;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export interface MenuSeparator {
  kind: "sep";
}

export type MenuEntry = MenuActionItem | MenuSeparator;

export interface OpenMenu {
  x: number;
  y: number;
  items: MenuEntry[];
}

interface ContextMenuStore {
  current: OpenMenu | null;
  open(x: number, y: number, items: MenuEntry[]): void;
  close(): void;
}

export const useContextMenu = create<ContextMenuStore>((set) => ({
  current: null,
  open: (x, y, items) => set({ current: { x, y, items } }),
  close: () => set({ current: null }),
}));
