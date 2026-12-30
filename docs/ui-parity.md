# UI/UX parity — diagrams.net-style editor shell (2026-12-30)

**Status:** merged to `main` via PR #4 (`d6e88fa`) on explicit owner
approval. Visual differences and the reported connector behavior remain
documented for follow-up; automated tests alone were not approval.
Per-task screenshot evidence: `docs/ui-parity/recap/`.

## Editor UX refinement pass — branch `feat/editor-ux-refinement`

- **Shapes:** dense five-column icon palette (24 pt previews; accessible
  names + tooltips retained) — layout locked by a new Playwright test.
- **Libraries:** grouped picker — Bundled/Optional headers with native
  disclosure markers, real thumbnails on installed libraries, pill switches,
  per-row installation status text, provenance/checksum disclosures, and an
  honest dashed empty frame (never fabricated previews) before install.
  Documented in `DESIGN-SYSTEM.md` before implementation.
- **Inspector:** Grid toggle uses the shared pill switch; `role="switch"`
  and all behavior tests unchanged.
- **Disappearing connector: REPRODUCED and FIXED.** Creating a connector and
  splitting the view within the 200 ms commit window let the new view's
  mount echo overwrite the pending scene, dropping the connector from every
  view. `splitActive`/tab-context split now flush in-flight edits first.
  Evidence: `app/tests/e2e/connector-lifecycle.spec.ts` (bindings survive
  save, close/reopen, document switching, undo/redo, split sync and save
  from the second pane) + a failing-first unit test.
- **Native draft identity:** collision-free draft file names (FNV-1a-64 of
  the full path) with byte-verified legacy migration; failed migrations keep
  the legacy bytes and still return the content. Fixed vectors asserted in
  both the Rust suite and TypeScript.
- **Screenshots (reviewed directly against the six references):**
  `docs/ui-parity/before-editor-ux/` vs `docs/ui-parity/after-editor-ux/`
  — 17 states each at 1280×800, plus 1440×900 and 1920×1080 editor states
  and dark Libraries at 1920×1080. Matrix + review notes:
  `docs/ui-parity/comparison.md` §5.
- **Native WKWebView: NOT RUN** (unchanged — no isolated harness; the
  checklist below applies to a review build of this branch).

**References:** six screenshots supplied by the owner are stored locally
under `docs/ui-parity/reference/` and intentionally excluded from Git. The
reference-based assessment is in `docs/ui-parity/comparison.md`; it records
material differences rather than claiming complete parity.

**Native verification:** NOT RUN as an interactive session — per
`docs/phase-0-native-isolation-design.md` (no safe isolated harness). A
review `.app` build is provided for the owner's manual acceptance (checklist
below); Playwright/Chromium results must not be read as on-device WKWebView
results.

## Before / after screenshots

- `docs/ui-parity/recap/` — **screenshots grouped by merged task** (start
  here): each folder has a README naming the task, what the image proves, and
  the tests that cover the behavior.
- `docs/ui-parity/before/*.png` — captured from `main@119a343` (pre-parity).
- `docs/ui-parity/after/*.png` — final recapture from this branch (17 states,
  same viewport 1280×800; larger viewports in `13-editor-*.png`; dark
  Libraries at 1920×1080 in `14-libraries-dark-1920x1080.png`).
- Regenerate with `UI_CAPTURE_DIR=docs/ui-parity/<dir> npx playwright test ui-capture.spec.ts`.

## Component parity matrix

See the reference-based matrix in `docs/ui-parity/comparison.md` §3. Browser
test success verifies behavior in Chromium, not visual parity or WKWebView.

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
- **Collision**: macOS uses an atomic no-replacement rename, including dangling
  symlinks; cross-directory and cross-extension paths are rejected.
- **Failed filesystem ops**: error surfaced, title input reverts, no state change.
- **Drafts**: writes are ordered per document. A dirty draft is saved under
  the new key before the old key is removed; a failed transfer retains the
  old draft and shows a warning. Native flattened keys can alias; this case
  avoids deleting the new draft. Flattened keys can still collide between
  different documents and need a separately designed migration.
- **Recents**: old path removed, new path added (Store + native menu sync).
- **Reopen**: close → reopen via the new path is regression-tested.
- Rust tests cover moves, collisions, dangling symlinks, concurrent rename
  attempts, and path restrictions. Browser tests cover edits during the move,
  draft ordering and failure, recents failure, save/close ordering and reopen.
  Interactive native verification is still outstanding.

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
- [ ] Select a shape; drag a quick-connect handle to another shape, move it,
      undo/redo, save and reopen. Repeat the reported disappearing-arrow case.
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
