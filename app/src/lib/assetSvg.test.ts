import { describe, expect, it } from "vitest";
import { sanitizeAssetSvg } from "./assetSvg";

describe("sanitizeAssetSvg", () => {
  it("preserves safe geometry and local gradient references", () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><rect width="10" height="10" fill="url(#g)"/></svg>`;
    const result = sanitizeAssetSvg(svg);
    expect(result).toContain("<rect");
    expect(result).toContain("url(#g)");
  });

  it("rejects SVG containing scripts, events, external references, or foreign content", () => {
    for (const body of [
      `<script>alert(1)</script>`,
      `<rect onclick="alert(1)" width="1" height="1"/>`,
      `<image href="https://example.invalid/x.png"/>`,
      `<foreignObject><div>unsafe</div></foreignObject>`,
      `<rect fill="url(https://example.invalid/x)"/>`,
      `<rect fill="\\75rl(https://example.invalid/x)"/>`,
    ]) {
      expect(() => sanitizeAssetSvg(`<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`)).toThrow();
    }
  });

  it("rejects malformed, non-SVG and oversized input", () => {
    expect(() => sanitizeAssetSvg("<svg><rect></svg>")).toThrow();
    expect(() => sanitizeAssetSvg("<html></html>")).toThrow();
    expect(() => sanitizeAssetSvg("x".repeat(1_000_001))).toThrow();
  });
});
