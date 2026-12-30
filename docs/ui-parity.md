# UI/UX parity — diagrams.net-style editor shell (2026-12-30)

**Status:** implementation complete on `feat/ui-parity-shell`, **pending human
visual + native acceptance**. Merge gate = owner approval (per review
directive); automated tests alone are not approval.

**Reference blocker:** the authoritative diagrams.net screenshot could not be
accessed in this session (not attached readably, not in the repo, workspace
searched, `~/Downloads`/`~/Desktop` sandbox-blocked). Place it at
`docs/ui-parity/reference/diagrams-net-editor.webp` to lift the blocker and
re-validate `docs/ui-parity/comparison.md` §3 against it. **No claim of
reference-based visual parity is made meanwhile.**

**Native verification:** NOT RUN as an interactive session — per
`docs/phase-0-native-isolation-design.md` (no safe isolated harness). A
review `.app` build is provided for the owner's manual acceptance (checklist
below); Playwright/Chromium results must not be read as on-device WKWebView
results.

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

## Libraries sidebar — priority verification (review finding A)

Structure (visually reviewed in `after/04-libraries.png`, functionally tested):

- **Back navigation** (← returns to Shapes), **Libraries heading**, **close ×** — present.
- **Compact vertically scrollable list** — present; long provenance URLs and
  SHA-256 strings are collapsed into per-row `Provenance` details so rows stay
  dense while disclosures remain accessible.
- **Library rows**: name, caption metadata (source/license/size), **right-aligned toggles** — bundled rows show checked state; optional packs show an
  explicit **Install** button (never shown as installed before install).
- **Persistent bottom actions**: the Shapes view keeps `Import SVG | More
  shapes`; the Libraries view intentionally adds no extra bottom bar because
  no additional real library operations exist (no importable library format is
  supported — no fake "Add library" control).

Behavior (automated, `shapes-sidebar.spec.ts` + `optional-pack.spec.ts`):

- Shapes ⇄ Libraries navigation, activation/deactivation, persistence across
  reload — covered.
- **Disabling a library does not touch shapes already inserted or saved**
  (new dedicated test: insert → save → disable → embedded image intact →
  re-enable restores availability).
- Installed vs available states, loading (Installing…), install failure with
  rollback — covered by optional-pack tests; checksums verified at install
  and re-verified on every load; offline behavior covered with
  `context.setOffline(true)` and zero external requests.

## Document rename semantics (review finding B)

Implemented as a **true rename**, not Save As (`actions.ts renameActiveDoc` +
`platform.rename` + Rust `rename_file`):

- The file **moves**: source is gone afterwards (no duplicate), content and
  dirty state untouched, extension preserved; same-directory only.
- **Collision**: an existing destination (on disk or open in another tab) is
  refused with a visible error banner; both files verified intact in tests.
- **Failed filesystem ops**: error surfaced, title input reverts, no state change.
- **Drafts**: old-path draft deleted; if the document is dirty, the draft is
  re-keyed to the new path (crash recovery keeps working).
- **Recents**: old path removed, new path added (Store + native menu sync).
- **Reopen**: close → reopen via the new path is regression-tested.
- Rust unit tests cover move/collision/missing-source; e2e covers the full
  UI flow, recents and reopen.

## Toolbar & undo/redo (review findings C/D)

- Tool dock: Excalidraw's built-in top-center dock is retained **because it
  already satisfies the shell requirements** (active state, tooltips,
  shortcuts, cursors); engine CSS is not overridden beyond hiding its zoom
  island. Icon sizing/spacing therefore follows the engine — recorded as an
  engine-specific difference, not silently accepted as reference parity.
- **Undo/redo**: `@excalidraw/excalidraw` exposes **no public history API**
  (verified against the shipped type definitions). Shell-level undo/redo
  buttons would require fragile third-party DOM/keyboard simulation, which
  the review forbade. Undo/redo therefore stays in Excalidraw's footer
  islands + ⌘Z/⌘⇧Z. Functional, position differs from the reference header —
  documented gap.
- Zoom anchor/sync: tests assert center-anchored zoom, live % equality with
  `appState.zoom`, fit and reset.

## Manual native acceptance checklist (owner — review `.app`)

- [ ] Application launches; window resize + fullscreen behave.
- [ ] Open existing `.excalidraw`, `.mmd`, `.mermaid` documents.
- [ ] Edit the document title → file renames on disk; collision is refused.
- [ ] Libraries: enable/disable packs; Install flow; restart → persisted.
- [ ] Insert shapes (click + drag); save; reopen embedded assets.
- [ ] Inspector: grid toggle, background, fill/stroke/width/opacity edits.
- [ ] Undo/redo (⌘Z / ⌘⇧Z) and zoom controls (+ trackpad pinch/⌘wheel).
- [ ] Sidebar + inspector toggles preserve viewport/selection.
- [ ] Keyboard shortcuts (⌘O/⌘S/⇧⌘I/⌘\) and native menus work.
- [ ] Mermaid workspace: source edit + limited preview.
- [ ] Light/dark appearance switch.
- [ ] Note: build is local/unsigned — Gatekeeper may require right-click → Open.

## Remaining parity gaps (explicit, do not claim done)

1. Multi-page documents + bottom-left page tabs (engines lack pages).
2. Inspector tab layout (Diagram/Style/Text) — implemented as sections.
3. Undo/redo live in Excalidraw's footer, not the top bar (no imperative API).
4. Page boundaries/page view mode, background image controls.
5. Connector routing options beyond solid/dashed + arrowheads.
6. Native WKWebView/trackpad/Retina/fullscreen verification (NOT RUN).
