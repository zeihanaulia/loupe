# UI/UX visual comparison — BEFORE vs AFTER (2026-12-30)

Branch: `feat/ui-parity-shell` · captured by `tests/e2e/ui-capture.spec.ts`
at the same 12 states, Chromium 1280×800 (plus 1440×900 and 1920×1080 for
the default editor state).

Second pass: branch `feat/editor-ux-refinement` (same day) — its own
before/after pairs (`main@a994aed` → this branch) are in §5 with the
reviewed images in `before-editor-ux/` and `after-editor-ux/`.

## 0. Reference and limitations

The owner supplied six diagrams.net screenshots. They are kept locally in
`docs/ui-parity/reference/` and deliberately excluded from Git at the owner's
request. The editor and Libraries references were inspected directly against
the running Chromium capture below. The references show dark chrome and a
dark grid; Loupe's capture uses its document's white canvas rather than
silently changing document colors. Viewport, zoom and document content differ,
so the screenshots are not pixel-equivalent.

![Current dark Libraries at 1920×1080](after/14-libraries-dark-1920x1080.png)

**Merged on owner approval (PR #4, `d6e88fa`).** This matrix stays an honest
reference-based assessment: rows marked PARTIAL/DEFERRED are known,
deliberately documented differences — not a claim of visual or native
interaction parity. Native WKWebView acceptance remains outstanding (manual
checklist in `docs/ui-parity.md`).

## 1. Side-by-side state pairs

| State | BEFORE (`main@119a343`) | AFTER (`feat/ui-parity-shell`) |
| --- | --- | --- |
| Empty workspace | ![before 01](before/01-empty-workspace.png) | ![after 01](after/01-empty-workspace.png) |
| Editor default | ![before 02](before/02-editor-default.png) | ![after 02](after/02-editor-default.png) |
| Shapes search | ![before 03](before/03-shapes-search.png) | ![after 03](after/03-shapes-search.png) |
| **Libraries view** | ![before 04](before/04-libraries.png) | ![after 04](after/04-libraries.png) |
| Inspector, no selection | ![before 05](before/05-inspector-no-selection.png) | ![after 05](after/05-inspector-no-selection.png) |
| Shape selected | ![before 06](before/06-shape-selected.png) | ![after 06](after/06-shape-selected.png) |
| Connector selected | ![before 07](before/07-connector-selected.png) | ![after 07](after/07-connector-selected.png) |
| Multi-select | ![before 08](before/08-multi-select.png) | ![after 08](after/08-multi-select.png) |
| Panels collapsed | ![before 09](before/09-collapsed-panels.png) | ![after 09](after/09-collapsed-panels.png) |
| Mermaid workspace | ![before 10](before/10-mermaid.png) | ![after 10](after/10-mermaid.png) |
| Dark mode | ![before 11](before/11-dark.png) | ![after 11](after/11-dark.png) |
| Light mode | ![before 12](before/12-light.png) | ![after 12](after/12-light.png) |
| 1440×900 | ![before 1440](before/13-editor-1440x900.png) | ![after 1440](after/13-editor-1440x900.png) |
| 1920×1080 | ![before 1920](before/13-editor-1920x1080.png) | ![after 1920](after/13-editor-1920x1080.png) |

## 2. What the images show (reviewed by OpenCode, not just test assertions)

- Top bar is compact (44 px) with icon-first controls, editable filename,
  search, inspector toggle and overflow ⋯ — no oversized text buttons.
- Bottom-right zoom pill renders all four controls (− · live % · + · fit);
  Excalidraw's built-in zoom island is gone; undo/redo remains bottom-left.
- Inspector header shows a live selection status ("Nothing selected");
  Page / Selection / View sections are grouped with hairline separation.
- Libraries view: back arrow, centered heading, close ×, scrollable rows
  with right-aligned toggles, bundled rows checked, optional packs showing
  Install + collapsible Provenance/checksums (rows compacted this pass).
- Canvas remains dominant; Excalidraw's floating tool dock stays top-center.
- Light and dark themes both render through the same tokens.

## 3. Component-level acceptance matrix (against supplied references)

| Component | Assessment | Notes |
| --- | --- | --- |
| Overall canvas-first composition | **PARTIAL** | Same three areas, but Loupe adds a tab/status bar and its panels lack the reference's floating rounded treatment. |
| Compact header | **PARTIAL** | Comparable height; action order, search and document controls differ. |
| Floating top toolbar | **PARTIAL** | Centered engine dock, but more tools, different icons and active styling. |
| Shapes sidebar | **PARTIAL** | Refinement pass made it a dense five-column icon grid (24 pt previews, accessible names kept as labels/tooltips), matching the reference's density; width and grouped headers unchanged. |
| Libraries navigation/search | **PARTIAL** | Back, close, search and scrolling exist; reference uses grouped lists and a persistent bottom action. Grouped Bundled/Optional headers with disclosure markers now exist; the bottom action stays absent because no real library import operation exists (no fake control). |
| Library rows/thumbnails/toggles | **PARTIAL** | Grouped rows now show real thumbnails, pill switches, availability/installation status text and provenance/checksum disclosures; uninstalled optional packs show an honest dashed empty frame, never fabricated previews. Optional disclosures still make those rows taller than the reference's compact rows. |
| Additional reference libraries | **DEFERRED** | Referenced vendor collections are not bundled; no placeholder libraries are shown. |
| Inspector hierarchy | **PARTIAL** | Contextual controls exist and toggle rows (Grid) now use the shared pill switch with `role="switch"`; the reference's Page/Diagram tabs remain deferred (§4.3). |
| Page-level settings | **PARTIAL** | Grid and background are supported; reference includes additional page and connection options. |
| Canvas/background/grid | **PARTIAL** | Grid can be enabled; Loupe preserves actual document background instead of automatically matching the dark reference. |
| Zoom | **PARTIAL** | Bottom-right zoom works but reset/fit visuals and reference's 1:1 control differ. |
| Quick connect | **PARTIAL** | Four directional handles and a chooser create Step, Decision or End shapes, or connect to an explicitly selected existing shape; the reference offers more choices and native acceptance is outstanding. |
| Undo/redo position | **PARTIAL** | Excalidraw footer and shortcuts remain; reference places actions in the header. |
| Page navigation/boundary | **DEFERRED** | Current scene engine has no multi-page document model. |
| Reference sharing | **DEFERRED** | Draw.io sharing is outside this local/offline editor scope. |
| Light appearance | **PARTIAL** | Loupe supports light mode; supplied references do not include a light counterpart for direct comparison. |

## 4. Remaining differences and justification

1. Page tabs bottom-left: not rendered — unsupported by current engines
   (no fake controls).
2. Undo/redo not moved to the top bar: `@excalidraw/excalidraw` exposes no
   undo/redo history API; fragile DOM/keyboard simulation was explicitly
   ruled out by the review. Footer islands + ⌘Z remain functional.
3. Inspector uses sections, not Diagram/Style/Text tabs: tabs would be empty
   or decorative for the supported property set.
4. Page boundary / page view mode / background image: Excalidraw scene model
   has no page concept.
5. Excalidraw's own tool-dock styling (icon set, active tint) is
   engine-provided; restyling it would require fragile third-party DOM
   manipulation and is documented as an engine-specific difference.

**Visual regression baselines (`tests/e2e/visual-editor.spec.ts-snapshots/`)
prove consistency with the committed baseline only — they are not evidence of
reference parity. The images above are the review artifact.**

## 5. Editor UX refinement pass — `feat/editor-ux-refinement` (2026-12-30)

BEFORE = `main@a994aed` (post-PR #4), AFTER = this branch. Both captured by
the same `tests/e2e/ui-capture.spec.ts` at the same states and reviewed
directly against the six owner references — not inferred from test results.

| State (Chromium) | BEFORE (`main@a994aed`) | AFTER (this branch) |
| --- | --- | --- |
| Editor default 1280×800 | ![b02](before-editor-ux/02-editor-default.png) | ![a02](after-editor-ux/02-editor-default.png) |
| Libraries picker 1280×800 | ![b04](before-editor-ux/04-libraries.png) | ![a04](after-editor-ux/04-libraries.png) |
| Shape selected 1280×800 | ![b06](before-editor-ux/06-shape-selected.png) | ![a06](after-editor-ux/06-shape-selected.png) |
| Dark shell 1280×800 | ![b11](before-editor-ux/11-dark.png) | ![a11](after-editor-ux/11-dark.png) |
| Editor 1440×900 | ![b1440](before-editor-ux/13-editor-1440x900.png) | ![a1440](after-editor-ux/13-editor-1440x900.png) |
| Editor 1920×1080 | ![b1920](before-editor-ux/13-editor-1920x1080.png) | ![a1920](after-editor-ux/13-editor-1920x1080.png) |

What the images show (reviewed directly):

- **Shapes** is a dense five-column icon grid (24 pt previews) instead of
  three-column labeled tiles; accessible names and tooltips are retained and
  a Playwright layout test locks the column count at the 240 pt sidebar.
- **Libraries** is a grouped picker: **Bundled**/**Optional** headers with
  native disclosure markers and right-aligned availability status, real
  thumbnails on every installed library, pill switches, per-row
  installation status text ("Not installed" / "Installing…" / "Installed ·
  Available offline"), and provenance/checksum disclosures. Uninstalled
  optional packs show a dashed empty frame — never fabricated thumbnails.
- **Inspector** Grid toggle uses the same pill switch (`role="switch"`
  unchanged); contextual selection controls render unchanged.
- Document colors are untouched in every state; only shell chrome follows
  the light/dark tokens.

Behaviour changes in this pass (not visible in stills):

- The reported **disappearing connector was reproduced and fixed**: a split
  within the 200 ms commit window let the new view's mount echo overwrite
  the pending scene, dropping the connector from every view. Split actions
  now flush in-flight edits first. Evidence:
  `app/tests/e2e/connector-lifecycle.spec.ts` (creation → bindings →
  save → reopen → document switch → undo/redo → split sync → save from the
  second pane) plus a failing-first unit test.
- Native draft identity is collision-free (FNV-1a-64 keyed file names) with
  byte-verified legacy migration; Rust suite and TypeScript lockstep vectors
  assert the same fixed names.

Still open, unchanged from §4: native WKWebView acceptance (owner manual
checklist in `docs/ui-parity.md`), engine-dock styling, undo/redo position,
inspector tabs, multi-page/page boundaries, and the deferred vendor library
collections.
