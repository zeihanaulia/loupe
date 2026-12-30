import { create } from "zustand";
import { sanitizeAssetSvg } from "../lib/assetSvg";

// Exact source and bytes are pinned; only this URL can be fetched by this UI.
export const lucideSample = {
  id: "lucide-sample",
  symbolId: "lucide-boxes",
  name: "Lucide sample",
  source: "https://raw.githubusercontent.com/lucide-icons/lucide/0.468.0/icons/boxes.svg",
  license: "ISC",
  bytes: 824,
  sha256: "7e301f6c38337389f5a96675d14cb9d8ef8a613329e99c3dfcf7c635bdd1faae",
} as const;
const STORAGE_KEY = "loupe.pack.lucide-sample.v1";

async function validate(bytes: Uint8Array): Promise<string> {
  if (bytes.length !== lucideSample.bytes) throw new Error("Download size does not match.");
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (hash !== lucideSample.sha256) throw new Error("Download integrity check failed.");
  const source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  return sanitizeAssetSvg(source);
}

interface OptionalPacks {
  svg: string | null;
  installing: boolean;
  error: string | null;
  load(): Promise<void>;
  install(): Promise<boolean>;
}

export const useOptionalPacks = create<OptionalPacks>((set, get) => ({
  svg: null,
  installing: false,
  error: null,
  async load() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return;
      const svg = await validate(new TextEncoder().encode(stored));
      set({ svg });
    } catch {
      set({ svg: null, error: "Stored library could not be verified; reinstall it." });
    }
  },
  async install() {
    if (get().installing) return false;
    set({ installing: true, error: null });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch(lucideSample.source, { credentials: "omit", redirect: "error", signal: controller.signal });
      if (!response.ok || !response.body) throw new Error("Download unavailable.");
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > lucideSample.bytes) {
          await reader.cancel();
          throw new Error("Download exceeds expected size.");
        }
        chunks.push(value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      const svg = await validate(bytes);
      // One storage operation only after all checks; leave previous data intact on failure.
      localStorage.setItem(STORAGE_KEY, new TextDecoder().decode(bytes));
      set({ svg, installing: false });
      return true;
    } catch (err) {
      set({ installing: false, error: `Installation failed: ${err instanceof Error ? err.message : "Unknown error."}` });
      return false;
    } finally {
      clearTimeout(timeout);
    }
  },
}));
