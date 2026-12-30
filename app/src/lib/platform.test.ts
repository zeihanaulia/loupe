import { describe, expect, it } from "vitest";
import { nativeDraftFileName, tauriPlatform } from "./platform";

describe("native draft file names", () => {
  it("mirrors the Rust draft_file_name fixed vectors", () => {
    // The same literals are asserted in src-tauri/src/lib.rs
    // (draft_file_names_are_collision_free_and_writes_stay_atomic).
    expect(nativeDraftFileName("/docs/a.excalidraw")).toBe(
      "_docs_a.excalidraw.b0ec8b672d0cc7d5.json",
    );
    expect(nativeDraftFileName("/docs/a b.excalidraw")).toBe(
      "_docs_a_b.excalidraw.d0c7de67e21b7243.json",
    );
    expect(nativeDraftFileName("/docs/a_b.excalidraw")).toBe(
      "_docs_a_b.excalidraw.0597afc87725a6a2.json",
    );
  });

  it("keeps legacy-flattened aliases as distinct identities", () => {
    expect(
      tauriPlatform.sameDraftKey("/docs/a b.excalidraw", "/docs/a_b.excalidraw"),
    ).toBe(false);
    expect(
      tauriPlatform.sameDraftKey("/docs/a.excalidraw", "/docs/a.excalidraw"),
    ).toBe(true);
  });
});
