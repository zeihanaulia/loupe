import { create } from "zustand";

/**
 * In-app text prompt. WKWebView has no window.prompt and the Tauri dialog
 * plugin has no text input, so Loupe ships its own HIG-styled modal that
 * works identically in the browser and the native app (DESIGN-SYSTEM §6.9).
 */
interface PromptState {
  message: string | null;
  defaultValue: string;
  resolve: ((value: string | null) => void) | null;
  ask(message: string, defaultValue?: string): Promise<string | null>;
  submit(): void;
  cancel(): void;
  setValue(_v: string): void;
  value: string;
}

export const usePrompt = create<PromptState>((set, get) => ({
  message: null,
  defaultValue: "",
  value: "",
  resolve: null,

  ask: (message, defaultValue = "") =>
    new Promise<string | null>((resolve) => {
      // A second prompt while one is open cancels the first.
      get().resolve?.(null);
      set({ message, defaultValue, value: defaultValue, resolve });
    }),

  submit: () => {
    const { resolve, value } = get();
    set({ message: null, resolve: null, value: "" });
    resolve?.(value);
  },

  cancel: () => {
    const { resolve } = get();
    set({ message: null, resolve: null, value: "" });
    resolve?.(null);
  },

  setValue: (value) => set({ value }),
}));

/** Convenience helper used by context-menu actions. */
export function askText(message: string, defaultValue?: string): Promise<string | null> {
  return usePrompt.getState().ask(message, defaultValue);
}
