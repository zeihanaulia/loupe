# UI/UX visual comparison — BEFORE vs AFTER (2026-12-30)

Branch: `feat/ui-parity-shell` · captured by `tests/e2e/ui-capture.spec.ts`
at the same 12 states, Chromium 1280×800 (plus 1440×900 and 1920×1080 for
the default editor state).

## 0. Reference screenshot — BLOCKED

**The diagrams.net reference image could not be accessed in this session:**
it was not attached in a readable form, is not present in the repository
(`docs/ui-parity/reference/` does not exist), is not anywhere in the
workspace tree, and `~/Downloads` / `~/Desktop` are blocked by the sandbox.

Consequently: **no claim of reference-based visual parity is made.** To lift
this blocker, place the image at:

```
docs/ui-parity/reference/diagrams-net-editor.webp
```

Once present, the component assessment in §3 must be re-validated against it
(the assessment below is against Loupe's own documented shell spec,
`DESIGN-SYSTEM.md` §6.2.1, plus the canonical diagrams.net composition).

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

## 3. Component-level parity assessment (vs DESIGN-SYSTEM §6.2.1 + canonical diagrams.net)

| Component | Assessment | Notes |
| --- | --- | --- |
| Top application bar | **Matches spec** | pending reference re-check |
| Floating tool toolbar | **Engine-provided, position matches** | Excalidraw dock; not duplicated |
| Left Shapes sidebar | **Matches spec** | search, groups, drag/click |
| **Libraries view** | **Matches spec** | verified functionally + visually (§4 of `ui-parity.md`) |
| Right inspector | **Functional & contextual; sections not tabs** | reference tabs pending image |
| Zoom controls | **Matches spec** | live sync proven by tests |
| Page navigation | **Gap (deferred)** | no engine supports pages |
| Undo/redo | **Engine footer islands** | no public history API (§5 `ui-parity.md`) |
| Canvas grid/page boundary | **Grid on demand; page view gap** | documented |

## 4. Remaining differences and justification

1. **Reference image unavailable** — blocker; assessment cannot be finalized
   against the authoritative screenshot (see §0).
2. Page tabs bottom-left: not rendered — unsupported by current engines
   (no fake controls).
3. Undo/redo not moved to the top bar: `@excalidraw/excalidraw` exposes no
   undo/redo history API; fragile DOM/keyboard simulation was explicitly
   ruled out by the review. Footer islands + ⌘Z remain functional.
4. Inspector uses sections, not Diagram/Style/Text tabs: tabs would be empty
   or decorative for the supported property set.
5. Page boundary / page view mode / background image: Excalidraw scene model
   has no page concept.
6. Excalidraw's own tool-dock styling (icon set, active tint) is
   engine-provided; restyling it would require fragile third-party DOM
   manipulation and is documented as an engine-specific difference.

**Visual regression baselines (`tests/e2e/visual-editor.spec.ts-snapshots/`)
prove consistency with the committed baseline only — they are not evidence of
reference parity. The images above are the review artifact.**
