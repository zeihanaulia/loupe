# UI/UX visual comparison — BEFORE vs AFTER (2026-12-30)

Branch: `feat/ui-parity-shell` · captured by `tests/e2e/ui-capture.spec.ts`
at the same 12 states, Chromium 1280×800 (plus 1440×900 and 1920×1080 for
the default editor state).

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
| Shapes sidebar | **PARTIAL** | Similar width and grouped shapes; Loupe uses larger labeled tiles, not the reference's dense grid. |
| Libraries navigation/search | **PARTIAL** | Back, close, search and scrolling exist; reference uses grouped lists and a persistent bottom action. |
| Library rows/thumbnails/toggles | **PARTIAL** | Bundled rows now show real thumbnails and right-aligned checkboxes; row density and native checkbox styling differ. Optional install disclosures increase row height. |
| Additional reference libraries | **DEFERRED** | Referenced vendor collections are not bundled; no placeholder libraries are shown. |
| Inspector hierarchy | **PARTIAL** | Contextual controls exist, but the reference's Page/Diagram tabs and toggle rows differ. |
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
