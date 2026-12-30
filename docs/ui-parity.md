# UI/UX parity — diagrams.net-style editor shell (2026-12-30)

**Status:** implemented on `feat/ui-parity-shell`; **reference:** the
diagrams.net editor layout supplied with the parity request. The reference
screenshot was not machine-readable in this session, so the canonical
diagrams.net editor composition was used as the visual reference; if a
specific screenshot differs, treat this document as the audit baseline to
reconcile.

**Native verification:** NOT RUN — per `docs/phase-0-native-isolation-design.md`
(no safe isolated harness in this environment). All interaction evidence is
Playwright/Chromium; do not read it as on-device WKWebView results.

## Before / after screenshots

- `docs/ui-parity/before/*.png` — captured from `main@119a343` (pre-parity).
- `docs/ui-parity/after/*.png` — captured from this branch after
  implementation (same states, same viewport 1280×800; larger viewports in
  `13-editor-*.png`).
- Regenerate with `UI_CAPTURE_DIR=docs/ui-parity/<dir> npx playwright test ui-capture.spec.ts`.

## Component parity matrix

| Area | diagrams.net reference | Loupe now | Parity |
| --- | --- | --- | --- |
| Top app bar | slim bar: menu, filename, view toggles, search, inspector toggle, overflow | 44 px bar: Shapes toggle, Open, Save, Search, **editable filename**, spacer, Inspector toggle, overflow ⋯ (Save As, PNG/SVG, Split/Stack/Merge) | ✅ |
| Floating tool toolbar | top-center tools | Excalidraw built-in top-center dock (selection/hand/shapes/connector/text/draw) with active state, tooltips, shortcuts, cursors | ✅ (built-in; not duplicated) |
| Left shapes sidebar | search, categories, compact previews, drag/click insert | existing sidebar (search, collapsible groups, drag+click insert, import) | ✅ |
| Libraries manager | back, heading, close, scroll list, thumbnails, name, toggle, enable/disable | existing Libraries view (back/heading/close, bundled + installed packs with integrity states) | ✅ |
| Right inspector | context tabs (Diagram/Style/Text) | contextual sections: **Page** (grid toggle+size, background) / **Style** (fill, stroke, width, opacity, line style, arrowheads, W/H) with functional edits | ✅ sections, ⚠ tabs not replicated (single scroll panel) |
| Canvas | dot grid, page boundary, snap, guides | Excalidraw: grid (toggle+size from Inspector), snapping, alignment guides, multi-select, context menus | ✅ grid on demand; ⚠ page boundary/view unsupported (gap) |
| Page navigation | bottom-left page tab + add/duplicate | **not rendered** — no engine supports pages | ❌ explicit gap (no fake UI) |
| Zoom controls | bottom-right − % + / fit | Loupe zoom control bottom-right: − / live % (click resets 100) / + / fit; syncs with trackpad & keyboard | ✅ |
| Undo/redo | header buttons | Excalidraw footer islands + ⌘Z/⌘⇧Z (imperative API exposes none) | ⚠ position gap, functional |
| Density/typography | compact dark | token-based compaction (44 px bar, 260 px inspector, 30 px icon targets), light+dark | ✅ |

## Interaction test results (this branch)

- Top bar: toggle aria-pressed, search focuses sidebar input, title rename
  writes a same-format sibling file (integrity path) — `editor-shell.spec.ts`.
- Zoom: in/out/fit/reset update the real canvas zoom and the % label matches
  `appState.zoom`; built-in Excalidraw zoom buttons hidden.
- Inspector: grid toggle + size reach the scene; shape fill/stroke width/
  opacity reach the scene; connector arrowheads/line style reach the scene.
- Viewport preservation: toggling panels keeps zoom, scroll and selection.
- Capability awareness: Mermaid hides zoom controls/grid/style sections and
  disables title rename; export disabled in overflow.
- Layout at 1440×900 and 1920×1080: top bar, zoom controls and inspector
  stay within viewport (no clipping).
- Visual baselines: `tests/e2e/visual-editor.spec.ts-snapshots/` (default,
  shape-selected, mermaid, dark) at 1280×800, 2% pixel tolerance.

## Remaining parity gaps (explicit, do not claim done)

1. Multi-page documents + bottom-left page tabs (engines lack pages).
2. Inspector tab layout (Diagram/Style/Text) — implemented as sections.
3. Undo/redo live in Excalidraw's footer, not the top bar (no imperative API).
4. Page boundaries/page view mode, background image controls.
5. Connector routing options beyond solid/dashed + arrowheads.
6. Native WKWebView/trackpad/Retina/fullscreen verification (NOT RUN).
