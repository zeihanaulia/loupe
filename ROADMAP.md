# Loupe — Product Roadmap

> Derived from the research report `reports/Loupe viewer project research.md` (Dec 28, 2026) with one amendment: **tabs + split view were promoted to the v1 headline feature** (user decision, Dec 28, 2026).

**Status (Dec 30, 2026):** the multi-engine branch (`119a343`), the initial
editor shell (PR #3, `7ee0955`) and the review-fix follow-up (PR #4,
`d6e88fa`) are merged — PR #4 on explicit owner approval after visual review.
Its reference-based visual assessment still records material differences
(`docs/ui-parity/comparison.md`), and native WKWebView acceptance is
outstanding. The owner-provided references are stored locally,
not committed; see `docs/ui-parity/comparison.md`, `docs/ui-parity.md` and the
per-task screenshot recap in `docs/ui-parity/recap/`.
The reported disappearing-connector case HAS been reproduced and fixed on
the review branch `feat/editor-ux-refinement`: splitting a view inside the
200 ms commit window let the new view's mount echo overwrite the pending
scene; split actions now flush in-flight edits, with lifecycle tests covering
save/reopen, document switching, undo/redo and split sync. That branch also
makes Shapes a dense five-column palette, rebuilds Libraries as a grouped
picker (real thumbnails, pill switches, status text, disclosure), and gives
native drafts collision-free identities with byte-verified legacy migration;
before/after pairs are in `docs/ui-parity/before-editor-ux/` and
`docs/ui-parity/after-editor-ux/`.
Bundled shape
libraries plus explicitly installed optional icon packs are live in the
Shapes sidebar; Mermaid (`.mmd`/`.mermaid`) is a registered second format
with an optional, deliberately limited offline preview. Full Mermaid
rendering, BPMN/DMN, `.drawio`, Quick Look, PDF export, auto-update and
notarization remain outstanding, and native WKWebView interactions are still
verified only through browser-equivalent tests, not on-device. Known
hardening debt (inherited or deferred): Tauri CSP is null and custom IPC
file commands are unscoped; `npm audit` reports 12 advisories in the
inherited `@excalidraw/excalidraw` dependency tree with no non-breaking fix
available.

## Scope principles

A visual thinking workspace that **opens in one click**. Preserve Excalidraw,
mind mapping, tabs and split editing while incrementally adding technology
assets and other modeling engines. Core editing and bundled assets work
offline; future updates or optional downloads require explicit user action.

## Product milestones

These milestones describe direction, not completed releases:

| Milestone | Scope | Status |
| --- | --- | --- |
| v1.0 | Excalidraw desktop viewer and editor | Implemented; save/recovery/conflict integrity covered by tests; native WKWebView audit outstanding |
| v1.1 | Structured mind mapping | Implemented with browser tests; native interaction audit outstanding |
| v1.2 | Offline technology asset library in Excalidraw | Partially implemented: bundled sidebar libraries + explicitly installed Lucide/Devicon packs with pinned checksums |
| v2.0 | Multi-engine architecture workspace | Partially implemented: format registry, Mermaid source engine (`.mmd`/`.mermaid`), limited offline preview; C4/React Flow, animation, BPMN/DMN remain |
| v2.1 | Illustrative animated architecture diagrams | Planned |
| v2.2 | BPMN and process modeling | Planned |

The architecture direction is approved; the full implementation plan and
architecture contract remain under review. Phase 0 safety/regression work is
authorized. See `docs/multi-engine-workspace-spec.md` and `tasks/`.

Large asset collections are optional, explicitly downloaded packs rather than
built-in app contents. Installed packs work offline; inserted assets must remain
self-contained in saved documents.

## Shipped slices (Dec 30, 2026) — evidence-backed

Implemented and covered by automated tests on the `feat/multi-engine-workspace`
branch (not yet merged to `main`):

- **Shapes sidebar (draw.io-style):** left sidebar with labeled search,
  collapsible groups, click-to-insert at canvas center and drag-to-drop;
  read-only split views reject drops. Groups: General (native editable
  rectangle, rounded rectangle, ellipse, diamond, line, arrow, text),
  Infrastructure (11 generic symbols), Network and security, Technology
  basics, Flowchart (12 symbols), UML basics, Network devices. Bundled
  symbols embed as sanitized SVG images; General shapes are native
  Excalidraw elements.
- **Optional icon packs:** Lucide sample + Lucide infrastructure (ISC) and
  Devicon technology + operations subsets (MIT) install only after an
  explicit button press; each asset is size- and SHA-256-checked before an
  atomic install, re-verified on load, and works offline. Trademark
  disclosures shown for brand libraries.
- **Mermaid second engine:** `.mmd` and `.mermaid` open/edit/save/reopen with
  drafts and conflict checks; native dispatch (Open Recent, cold start,
  macOS open events) and bundle file association accept both extensions;
  Save As refuses cross-format destinations. Optional offline preview covers
  only linear flowcharts (TD/TB/BT/LR/RL, ≤30 nodes, plain labels) and
  rejects everything else instead of drawing a misleading diagram.
- **Document integrity:** atomic writes, recovery drafts, external-modification
  protection, serialized saves, and version policy remain enforced
  (`src/store/phase0-integrity.test.ts`, Rust `save_text_atomic` tests).

Still outstanding (honest gaps): full Mermaid rendering/validation, C4 with
React Flow, animation (v2.1), BPMN/DMN (v2.2), `.drawio` adapter, Quick Look,
PDF export, signed/notarized auto-updates, and any on-device WKWebView
verification.

---

## Approved feature: Mind mapping (v1.1)

**Status: APPROVED (Dec 28, 2026).** A first-class mind mapping layer built **on top of the existing Excalidraw engine** — no second canvas, no rebuilt engine. Topics are ordinary Excalidraw elements carrying versioned `customData.mindmap` metadata (round-trip validated), so mind maps coexist with sticky notes, shapes, images, and freehand drawings in the same document.

Scope:

- **Create** a mind map directly on the infinite canvas (context menu → *New Mind Map*).
- **Structure:** root/child/sibling topics, nested branches; **Tab** = child, **Enter** = sibling, **double-click** = edit text inline (native Excalidraw bound text).
- **Layout:** automatic via `d3-hierarchy` + `d3-flextree` (default tree strategy) with collision avoidance, plus **ELK.js** as an alternative layered strategy; directions **left, right, bilateral, top-down, bottom-up**; curved connectors rendered as sampled-bezier Excalidraw arrows.
- **Interaction:** drag a branch onto another topic to reparent (snap-back relayout otherwise), collapse/expand subtrees (subtree stashed in `customData` — nothing lost on save), branch delete/move/copy/style, undo/redo for every structural operation (Excalidraw history, `CaptureUpdateAction.IMMEDIATELY`).
- **Styling & metadata:** automatic branch coloring (palette by root branch) + per-branch custom color; topic icons, notes, hyperlinks (native element link), attachments (metadata, shown in the Inspector).
- **Interchange:** Markdown outline import/export, OPML import/export; PNG/SVG/Excalidraw export reuses the existing export pipeline.
- **Compatibility goal:** preserve existing `.excalidraw` documents, file
  association, tabs/splits, save and offline behavior. Custom-data round-trip
  tests cover part of this goal; end-to-end and native compatibility still
  require verification.

Design follows `DESIGN-SYSTEM.md` (§6.8 Mind map controls): keyboard-first, contextual controls, minimal chrome.

---

## v1 — four verbs: open, view, navigate, export

### 1. Import (open)
- `.excalidraw` file association — double-click opens directly.
- Drag-and-drop onto the window with a **preview sheet** before opening.
- Paste a scene JSON from the clipboard.
- **Recent files** list.
- **Tabs & split view** ⭐ — the v1 headline feature:
  - **Tabs**: open many diagrams in one window (⌘T new tab, ⌘W close, ⌘⌥←/→ switch tabs; tab toggles live in the **View** menu per HIG rules).
  - **Split view**: divide the window into two side-by-side panes (drag a tab to the edge / Split menu), one diagram per pane — ideal for comparing two sketches.
  - Persistence: open tabs are restored when the app relaunches (session restore).
  - Multiple views of one editable file require one authoritative document
    session; independent per-view state must not cause stale writes or lost
    updates. Existing behavior requires a Phase 0 audit.

### 2. View
- Editing/viewing with pan/zoom — canonical Excalidraw shortcuts: **Shift+1** (zoom-to-fit), **Shift+2** (zoom-to-selection), **Cmd+0** (reset 100%), **Cmd+wheel** (zoom).
- Dark/light follows the system, **with a manual System/Light/Dark override** (View ▸ Appearance menu + canvas context menu — amendment Dec 28, 2026, see DESIGN-SYSTEM §6.7).
- Performance: benchmark representative small and 5,000-element scenes,
  startup, latency, frame time and memory before setting numerical targets.

### 3. Navigate
- Next/prev frame: **PageUp/PageDown + arrow** (frames are Excalidraw's de-facto "pages").
- Jump-to-frame from a frame list.
- Zoom-to-content, fullscreen.

### 4. Export (output & distribution)
- Export **PNG/SVG** (PDF later).
- **Quick Look + Finder thumbnails** via a preview extension.
- **Signed + notarized** builds, auto-update (**Tauri updater** / Sparkle) + GitHub Releases.
- **Offline core** — no network needed for editing or bundled assets; future
  updates/downloads require explicit user action.
- Disclaimer **"unofficial / not affiliated with Excalidraw"** (mandatory — reputation hygiene).

---

## Historical v1.1 — Mind map experience

Mind mapping remains in scope alongside the new multi-engine direction.
**Implemented** means code exists, not that the complete user experience or
native compatibility has been verified. Planned items are not commitments
that all design and interaction decisions have already been resolved.

| Priority | Feature | Status |
| --- | --- | --- |
| P0 | Keyboard navigation & editing (Tab, Enter, Shift+Enter, F2, arrows, Space, undo/redo) | partially implemented; audit shortcuts, focus and conflicts |
| P0 | Automatic layout & reparenting | implemented; audit interactions, undo/redo and native behavior |
| P0 | Document persistence & compatibility | partially covered by tests; audit save, reopen, recovery and interchange |
| P1 | Mind map visual presets (Minimal, Colorful, Organic, Dark) | planned |
| P1 | Collapse / expand branches | implemented; audit interaction and save/reopen |
| P1 | Multiple layout modes (balanced, logic tree, org chart, fishbone, timeline, radial) — switch without touching the data | planned |
| P1 | Outline editor with bidirectional canvas sync | planned |
| P2 | Markdown & OPML import/export | implemented; audit round-trip and compatibility |
| P2 | Search across documents | planned |
| P2 | Mermaid diagram integration | partially implemented: source editor (`.mmd`/`.mermaid`) with open/save round-trip and a deliberately limited offline linear-flowchart preview; full rendering and validation not implemented |
| P1 | Presentation mode for animated architecture | planned |
| P2 | CLI for AI coding agents and versioned JSON schema | planned |

### Next: P0 audit and acceptance

1. Inventory the shortcuts actually implemented and compare them with the
   proposed keys and Excalidraw's existing shortcuts. Verify topic selection,
   text-editing focus, keyboard navigation, collapse/expand and undo/redo.
2. Exercise automatic layout and reparenting on nested maps, including
   cancel/snap-back, branch changes, undo/redo and connector placement.
3. Test save, close, reopen, recovery, external edits and conflict handling
   with real `.excalidraw` files. Check that unrelated canvas elements and
   mind map metadata survive round trips, including in Excalidraw itself.
4. Repeat critical flows in the native macOS app as well as automated tests,
   using isolated test data. The existing native smoke script is destructive
   to the active session and must not be run against user data.
5. Record evidence and remaining gaps before marking any P0 item validated.

Shortcut policy is a design target, not a verified implementation: intercept
mind map keys only in an appropriate topic context, preserve text editing and
Excalidraw's non-topic shortcuts, and resolve the `Space` collapse versus
canvas-panning conflict explicitly.

After Phase 0, the technology asset library (v1.2) is now largely in place:
bundled sidebar libraries and optional packs with pinned provenance exist and
are tested. The next priorities, in order, are: (1) full Mermaid rendering
and syntax validation via the bundled `mermaid` package, with the same
document-session safety rules; (2) the C4/React Flow architecture engine;
(3) animation (v2.1) and BPMN/DMN (v2.2) as later engines. Mind map presets,
layout modes and bidirectional outline remain planned; layout switching must
preserve topic structure.

## Other planned capabilities

| Feature | Note |
| --- | --- |
| `.drawio` support | Future adapter; preserve native format rather than forcing a universal model |
| Presentation mode | P1 for animated architecture; see Phase 4 |
| Content search | Planned as P2; outside the current mind map focus |
| Version history | Future; document ownership and persistence must be safe |
| Engine-specific editing | Planned; reuse established engines rather than rebuilding them |

---

## Finalized decisions (from research + user amendments)

- **Name:** "Loupe Draw" / "Loupe Viewer" (composite brand) — register `loupeviewer.com`/`loupedraw.com`.
- **Stack (user decision, Dec 28, 2026): Tauri v2 + Rust.** Web frontend (HTML/CSS/JS) in the macOS system WebView (WKWebView), Rust backend for file I/O. Embed `@excalidraw/excalidraw` 0.18.x; JSON validation is intentionally shallow — the official `restore()` normalizes.
- **Design system:** `DESIGN-SYSTEM.md` reviewed against the HIG (Dec 28, 2026) — the benchmark for all UI.

### Tauri implications that must be handled (from research)

| Area | Implication |
| --- | --- |
| File association | Tauri `fileAssociations` only emits exported declarations; `.excalidraw` needs a manual **`UTImportedTypeDeclarations` entry in Info.plist** + `CFBundleDocumentTypes` with role Viewer; there is an `LSHandlerRank` bug (tauri #13159) — verify on a real build |
| Quick Look extension | **Still requires Swift** (QLPreviewingController) — a separate target, unaffected by the stack choice; render previews with the official Excalidraw exporter |
| Auto-update | Use the **Tauri updater** (signing key required — consistent with the signed-build plan); consider Sparkle only for manual builds |
| Tab & split view | Frontend-driven: custom tab bar in the webview (HIG rule: toggles in the View menu) or Tauri v2 multi-webview per pane; session restore persisted via the Store plugin |
| Menus & shortcuts | Native Tauri menus (`tauri::menu`) for the macOS menu bar; every command must exist in the menu bar (not only the toolbar) |
| Build | Rust toolchain + `cargo tauri build`; first build is slow (~1–2 minutes) — normal |

## Historical v1 implementation order

1. Scaffold the Tauri v2 app (Rust + frontend) — one window showing a file via `@excalidraw/excalidraw`.
2. Rust file I/O: open/save `.excalidraw`, file association (manual Info.plist), drag-drop, recent files.
3. **Tabs + split view** (v1 core) + session restore.
4. Frame navigation + zoom shortcuts (Excalidraw canonical).
5. Export PNG/SVG.
6. Native menu bar + standard macOS keyboard shortcuts.
7. Quick Look extension (separate Swift target).
8. Signed/notarized build + updater + "unofficial" disclaimer.
