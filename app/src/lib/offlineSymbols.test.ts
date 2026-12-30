import { describe, expect, it } from "vitest";
import { sanitizeAssetSvg } from "./assetSvg";
import { offlineLibraries, offlineSymbols, searchOfflineSymbols } from "./offlineSymbols";

describe("offline symbol catalog", () => {
  it("finds generic infrastructure symbols by name and keyword", () => {
    expect(searchOfflineSymbols(" message broker ").map((symbol) => symbol.id)).toContain("queue");
    expect(searchOfflineSymbols("CLOUD").map((symbol) => symbol.id)).toContain("cloud");
    expect(searchOfflineSymbols("routing").map((symbol) => symbol.id)).toContain("gateway");
    expect(searchOfflineSymbols("security").map((symbol) => symbol.id)).toContain("firewall");
    expect(searchOfflineSymbols("not-a-symbol")).toEqual([]);
  });

  it("gives every symbol a unique id and a sanitizable self-contained SVG", () => {
    expect(new Set(offlineSymbols.map((symbol) => symbol.id)).size).toBe(offlineSymbols.length);
    for (const symbol of offlineSymbols) {
      expect(sanitizeAssetSvg(symbol.svg)).toContain("<svg");
    }
  });

  it("keeps the additional flowchart symbols searchable in the existing library", () => {
    const library = offlineLibraries.find((item) => item.id === "flowchart")!;
    for (const [query, id] of [
      ["manual input", "flow-manual-input"],
      ["initialize", "flow-preparation"],
      ["off page", "flow-off-page"],
      ["internal storage", "flow-internal-storage"],
      ["stored data", "flow-stored-data"],
      ["screen output", "flow-display"],
    ]) {
      expect(library.symbolIds as readonly string[]).toContain(id);
      expect(searchOfflineSymbols(query).map((symbol) => symbol.id)).toContain(id);
    }
  });

  it("makes generic cloud symbols searchable in the infrastructure library", () => {
    const library = offlineLibraries.find((item) => item.id === "infrastructure")!;
    for (const [query, id] of [
      ["virtual machine", "infra-vm"], ["object bucket", "infra-object-storage"],
      ["serverless function", "infra-function"], ["compute cluster", "infra-cluster"],
      ["metrics", "infra-monitoring"], ["cache", "infra-cache"],
    ]) {
      expect(library.symbolIds as readonly string[]).toContain(id);
      expect(searchOfflineSymbols(query).map((symbol) => symbol.id)).toContain(id);
    }
  });

});
