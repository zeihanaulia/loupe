import { create } from "zustand";
import { sanitizeAssetSvg } from "../lib/assetSvg";

const base = "https://raw.githubusercontent.com/devicons/devicon/v2.18.0/icons/";
export const deviconCollection = {
  id: "devicon-technology",
  name: "Devicon technology",
  source: base,
  license: "MIT",
  assets: [
    { id: "docker", name: "Docker", bytes: 4452, sha256: "3fd830ea69431ed7a0b8d068cd5b34ad3f00a1a78195d50f13ff56713f2462e1" },
    { id: "kubernetes", name: "Kubernetes", bytes: 8951, sha256: "fb31e4163238978201cfde0601728ee5168b74e476c32c37739bed626fa281ae" },
    { id: "postgresql", name: "PostgreSQL", bytes: 9178, sha256: "f220a436258ed014c512ba4f9c0de6b9e5c2c4b55331a0a29f8c7a1a12c36443" },
    { id: "nodejs", name: "Node.js", bytes: 1806, sha256: "3218687c5ea24a4d4c0a33dc5c287da38c33a72dcfe9382469d7ce4e0bf661fb" },
    { id: "python", name: "Python", bytes: 2300, sha256: "71493b4a732f0532b3a03a7a95da3ee11a65766367c8303b901ffbe7bf91a3a2" },
  ],
} as const;

export const deviconOperations = {
  id: "devicon-operations",
  name: "Devicon operations",
  source: base,
  license: "MIT",
  assets: [
    { id: "git", name: "Git", bytes: 778, sha256: "717a57ea97bf7e86de721dab3e68afac66332a10676d5c9abce4ae6a5a9c9983" },
    { id: "typescript", name: "TypeScript", bytes: 943, sha256: "c9191199f4049920c2fc19035b8a6664f37f4689fcd9e8434e786097e78863f0" },
    { id: "nginx", name: "NGINX", bytes: 1094, sha256: "a28c7002fda6748bb018fa5f89ba3d38c622db720d65aa88668208a3cc839900" },
    { id: "redis", name: "Redis", bytes: 1728, sha256: "4707378b190878f36f7e6e1c01fa3ee7e7884c76101809d191dddd943a2e6bdb" },
    { id: "grafana", name: "Grafana", bytes: 4958, sha256: "2dec200d4e56521bec8dd463173c623b33b8c97e6159cac9b3ed00b6bff0f6ad" },
    { id: "prometheus", name: "Prometheus", bytes: 1223, sha256: "cae70cfcf9a8b88de32ab1035819d0c7c9a2b278048112f8c9f99dae42b5b657" },
  ],
} as const;

type Asset = { id: string; name: string; bytes: number; sha256: string };
type Manifest = { id: string; assets: readonly Asset[] };
type Symbol = { id: string; name: string; svg: string };

async function verify(manifest: Manifest, asset: Asset, bytes: Uint8Array): Promise<Symbol> {
  if (bytes.length !== asset.bytes) throw new Error(`${asset.name}: size mismatch.`);
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  if (hash !== asset.sha256) throw new Error(`${asset.name}: integrity check failed.`);
  return { id: `${manifest.id}-${asset.id}`, name: asset.name,
    svg: sanitizeAssetSvg(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) };
}

async function download(asset: Asset, signal: AbortSignal): Promise<Uint8Array> {
  const response = await fetch(`${base}${asset.id}/${asset.id}-original.svg`,
    { credentials: "omit", redirect: "error", signal });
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

function createDeviconStore(manifest: Manifest) {
const key = `loupe.pack.${manifest.id}.v1`;
return create<CollectionStore>((set, get) => ({
  symbols: [], installing: false, error: null,
  async load() {
    try {
      const stored = localStorage.getItem(key);
      if (!stored) return;
      if (stored.length > 60_000) throw new Error("Stored pack too large.");
      const data: unknown = JSON.parse(stored);
      if (!Array.isArray(data) || data.length !== manifest.assets.length ||
          !data.every((item) => typeof item === "string")) throw new Error("Invalid stored pack.");
      const symbols = await Promise.all(manifest.assets.map((asset, i) =>
        verify(manifest, asset, new TextEncoder().encode(data[i]))));
      set({ symbols, error: null });
    } catch {
      set({ symbols: [], error: "Stored Devicon library could not be verified; reinstall it." });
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
      for (const asset of manifest.assets) {
        const bytes = await download(asset, controller.signal);
        symbols.push(await verify(manifest, asset, bytes));
        raw.push(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      }
      localStorage.setItem(key, JSON.stringify(raw));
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
}

export const useDeviconCollection = createDeviconStore(deviconCollection);
export const useDeviconOperations = createDeviconStore(deviconOperations);
