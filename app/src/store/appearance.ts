import { create } from "zustand";

export type AppearanceMode = "system" | "light" | "dark";
export type EffectiveTheme = "light" | "dark";

const STORAGE_KEY = "loupe.appearance";

function readStoredMode(): AppearanceMode {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === "light" || v === "dark" || v === "system") return v;
  } catch {
    /* ignore */
  }
  return "system";
}

function systemPrefersDark(): boolean {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
}

function applyTheme(mode: AppearanceMode): void {
  const root = document.documentElement;
  if (mode === "system") root.removeAttribute("data-theme");
  else root.dataset.theme = mode;
}

export function effectiveOf(mode: AppearanceMode): EffectiveTheme {
  return mode === "system" ? (systemPrefersDark() ? "dark" : "light") : mode;
}

interface AppearanceStore {
  mode: AppearanceMode;
  effective: EffectiveTheme;
  setMode(mode: AppearanceMode): void;
  /** system → light → dark → system (context-menu quick switch). */
  cycle(): void;
}

const initialMode = readStoredMode();
applyTheme(initialMode);

export const useAppearance = create<AppearanceStore>((set, get) => ({
  mode: initialMode,
  effective: effectiveOf(initialMode),

  setMode: (mode) => {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      /* ignore */
    }
    applyTheme(mode);
    set({ mode, effective: effectiveOf(mode) });
    // Keep native View ▸ Appearance checkmarks in sync.
    void import("../lib/platform").then(({ isTauri }) => {
      if (!isTauri) return;
      return import("@tauri-apps/api/core").then((core) =>
        core.invoke("set_appearance_mode", { mode }).catch(() => {}),
      );
    });
  },

  cycle: () => {
    const next: Record<AppearanceMode, AppearanceMode> = {
      system: "light",
      light: "dark",
      dark: "system",
    };
    get().setMode(next[get().mode]);
  },
}));

// Follow the system live while the mode is "system".
window
  .matchMedia?.("(prefers-color-scheme: dark)")
  .addEventListener?.("change", () => {
    const { mode, setMode } = useAppearance.getState();
    if (mode === "system") setMode("system"); // recompute effective + notify
  });

export function appearanceLabel(mode: AppearanceMode): string {
  return mode === "system" ? "System" : mode === "light" ? "Light" : "Dark";
}
