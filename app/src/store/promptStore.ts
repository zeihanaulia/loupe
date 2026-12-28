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

  /** Two-button confirm — used during window close (never a native dialog:
   *  a native alert issued inside a close event can end up behind the
   *  window, leaving it impossible to close). */
  confirmMessage: string | null;
  confirmOk: string;
  confirmCancel: string;
  confirmResolve: ((value: boolean) => void) | null;
  askConfirm(message: string, ok?: string, cancel?: string): Promise<boolean>;
  resolveConfirm(value: boolean): void;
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

  confirmMessage: null,
  confirmOk: "OK",
  confirmCancel: "Cancel",
  confirmResolve: null,

  askConfirm: (message, ok = "OK", cancel = "Cancel") =>
    new Promise<boolean>((resolve) => {
      get().confirmResolve?.(false); // a pending confirm resolves false
      set({ confirmMessage: message, confirmOk: ok, confirmCancel: cancel, confirmResolve: resolve });
    }),

  resolveConfirm: (value) => {
    const { confirmResolve } = get();
    set({ confirmMessage: null, confirmResolve: null });
    confirmResolve?.(value);
  },
}));

/** Convenience helper used by context-menu actions. */
export function askText(message: string, defaultValue?: string): Promise<string | null> {
  return usePrompt.getState().ask(message, defaultValue);
}

/** In-app two-button confirm (see PromptState.confirmMessage). */
export function askConfirm(
  message: string,
  ok?: string,
  cancel?: string,
): Promise<boolean> {
  return usePrompt.getState().askConfirm(message, ok, cancel);
}
