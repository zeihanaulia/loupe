import { create } from "zustand";
import { sanitizeAssetSvg } from "../lib/assetSvg";

const base = "https://raw.githubusercontent.com/lucide-icons/lucide/0.468.0/icons/";
export const lucideCollection = {
  id: "lucide-infrastructure",
  name: "Lucide infrastructure",
  source: base,
  license: "ISC",
  assets: [
    { id: "boxes", name: "Lucide Boxes", bytes: 824, sha256: "7e301f6c38337389f5a96675d14cb9d8ef8a613329e99c3dfcf7c635bdd1faae" },
    { id: "database", name: "Lucide Database", bytes: 329, sha256: "471eb14bc8d144896a82dfc4aa9daf350f769f0896f4bef33e50aabdbb51130d" },
    { id: "server", name: "Lucide Server", bytes: 413, sha256: "f7bea54b609dc488f3b848995014041846b2443fd2a880653e9e583d7a034f61" },
    { id: "cloud", name: "Lucide Cloud", bytes: 275, sha256: "28a34022ed00177eb1f218eea5d2b7af30d09b529187fe32219e4dd8ea2b9740" },
    { id: "container", name: "Lucide Container", bytes: 506, sha256: "8a41c445ba181b69b4ccf652f46fec5df0f410d64fff5e2cc202600b4862c633" },
    { id: "network", name: "Lucide Network", bytes: 445, sha256: "626be730feea1e5ea7539fbf78b4a3fcb927ce5d7dc43364f2216908672ac792" },
    { id: "workflow", name: "Lucide Workflow", bytes: 351, sha256: "ae99ea8f56a2835a2cca35b2fbb57643ab73443610970dba23e24bd9df75cfec" },
    { id: "shield-check", name: "Lucide Shield check", bytes: 415, sha256: "8d4fcdbde5bba4abb1a2f6fe53e37ceb6343a1d5449a9d88f6f97c1971d26c4e" },
  ],
} as const;

const key = "loupe.pack.lucide-infrastructure.v1";
type Asset = (typeof lucideCollection.assets)[number];
type Symbol = { id: string; name: string; svg: string };

async function verify(asset: Asset, bytes: Uint8Array): Promise<Symbol> {
  if (bytes.length !== asset.bytes) throw new Error(`${asset.name}: size mismatch.`);
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (hash !== asset.sha256) throw new Error(`${asset.name}: integrity check failed.`);
  return { id: `lucide-infrastructure-${asset.id}`, name: asset.name,
    svg: sanitizeAssetSvg(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) };
}

async function download(asset: Asset, signal: AbortSignal): Promise<Uint8Array> {
  const response = await fetch(`${base}${asset.id}.svg`, { credentials: "omit", redirect: "error", signal });
  if (!response.ok || !response.body) throw new Error(`${asset.name}: download unavailable.`);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > asset.bytes) { await reader.cancel(); throw new Error(`${asset.name}: download too large.`); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

interface CollectionStore {
  symbols: Symbol[];
  installing: boolean;
  error: string | null;
  load(): Promise<void>;
  install(): Promise<boolean>;
}

export const useLucideCollection = create<CollectionStore>((set, get) => ({
  symbols: [], installing: false, error: null,
  async load() {
    try {
      const stored = localStorage.getItem(key);
      if (!stored) return;
      if (stored.length > 20_000) throw new Error("Stored pack too large.");
      const data: unknown = JSON.parse(stored);
      if (!Array.isArray(data) || data.length !== lucideCollection.assets.length ||
          !data.every((item) => typeof item === "string")) throw new Error("Invalid stored pack.");
      const symbols = await Promise.all(lucideCollection.assets.map((asset, i) => verify(asset, new TextEncoder().encode(data[i]))));
      set({ symbols, error: null });
    } catch {
      set({ symbols: [], error: "Stored collection could not be verified; reinstall it." });
    }
  },
  async install() {
    if (get().installing) return false;
    set({ installing: true, error: null });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);
    try {
      const raw: string[] = [];
      const symbols: Symbol[] = [];
      for (const asset of lucideCollection.assets) {
        const bytes = await download(asset, controller.signal);
        symbols.push(await verify(asset, bytes));
        raw.push(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      }
      localStorage.setItem(key, JSON.stringify(raw)); // atomic publication after every asset passes
      set({ symbols, installing: false });
      return true;
    } catch (err) {
      set({ installing: false, error: `Installation failed: ${err instanceof Error ? err.message : "Unknown error."}` });
      return false;
    } finally {
      clearTimeout(timeout);
    }
  },
}));
