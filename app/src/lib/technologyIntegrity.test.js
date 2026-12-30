import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { offlineSymbols, technologyManifest } from "./offlineSymbols";

it("verifies source, license, byte length and pinned SHA-256 for each technology asset", () => {
  expect(technologyManifest).toHaveLength(3);
  for (const entry of technologyManifest) {
    const symbol = offlineSymbols.find((item) => item.id === entry.id);
    expect(symbol, entry.id).toBeDefined();
    const bytes = Buffer.from(symbol.svg, "utf8");
    expect(entry.source).toBe("Loupe original");
    expect(entry.license).toBe("MIT");
    expect(bytes.length).toBe(entry.bytes);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(entry.sha256);
  }
});
