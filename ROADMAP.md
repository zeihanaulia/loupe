# Loupe — Roadmap & v1 Scope

> Derived from the research report `reports/Loupe viewer project research.md` (Dec 28, 2026) with one amendment: **tabs + split view were promoted to the v1 headline feature** (user decision, Dec 28, 2026).

**Status (Dec 28, 2026): v1 IMPLEMENTED in `app/`** — all acceptance tests pass:
unit 37/37 (Vitest), e2e 8/8 (Playwright), native smoke 8/8 (`scripts/native-smoke.sh`, app bundle 7.5 MiB).
"Deferred to v2" items below remain deferred. Remaining v1 work: Quick Look extension (Swift), PDF export, Sparkle auto-update, notarization signing.

## Scope principles

A viewer that **opens in one click** — not the seventh editor. Anything that does not serve "open, view, navigate, export" is deferred.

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
- **Compatibility:** existing `.excalidraw` documents, file association, tabs/splits, save, and offline behavior are untouched; validated via customData round-trip tests.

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
  - Tab state (title, order) is per window; the same file may be open in two tabs (read-only semantics make this safe).

### 2. View
- Editing/viewing with pan/zoom — canonical Excalidraw shortcuts: **Shift+1** (zoom-to-fit), **Shift+2** (zoom-to-selection), **Cmd+0** (reset 100%), **Cmd+wheel** (zoom).
- Dark/light follows the system, **with a manual System/Light/Dark override** (View ▸ Appearance menu + canvas context menu — amendment Dec 28, 2026, see DESIGN-SYSTEM §6.7).
- Performance target: files with **5000+ elements** stay responsive (a viewer renders once without autosave overhead — a claim testable against competitors).

### 3. Navigate
- Next/prev frame: **PageUp/PageDown + arrow** (frames are Excalidraw's de-facto "pages").
- Jump-to-frame from a frame list.
- Zoom-to-content, fullscreen.

### 4. Export (output & distribution)
- Export **PNG/SVG** (PDF later).
- **Quick Look + Finder thumbnails** via a preview extension.
- **Signed + notarized** builds, auto-update (**Tauri updater** / Sparkle) + GitHub Releases.
- **Fully offline** — zero network requests.
- Disclaimer **"unofficial / not affiliated with Excalidraw"** (mandatory — reputation hygiene).

---

## Phase 2 — Mind map experience (APPROVED, Dec 28 2026)

Focused expansion of the mind mapping layer (no new diagram types yet).
Priorities — ✓ = already shipped:

| Priority | Feature | Status |
| --- | --- | --- |
| P0 | Keyboard navigation & editing (Tab/Enter/⌘Z ✓, plus Shift+Enter, F2, arrow navigation, Space collapse) | in progress |
| P0 | Automatic layout & reparenting | ✓ shipped |
| P0 | Document persistence & compatibility | ✓ shipped (customData round-trip tests) |
| P1 | Mind map visual presets (Minimal, Colorful, Organic, Dark) | planned |
| P1 | Collapse / expand branches | ✓ shipped |
| P1 | Multiple layout modes (balanced, logic tree, org chart, fishbone, timeline, radial) — switch without touching the data | planned |
| P1 | Outline editor with bidirectional canvas sync | planned |
| P2 | Markdown & OPML import/export | ✓ shipped |
| P2 | Search across documents | planned |
| P2 | Mermaid diagram integration | planned |
| P3 | Presentation mode | planned |
| P3 | CLI for AI coding agents (e.g. OpenCode emits a `.excalidraw` mind map from repo/architecture analysis and Loupe opens it) | planned |

Keyboard reconciliation note: Loupe intercepts a key only while a mind-map
topic is the active context and no text field is editing; when a non-topic
element is selected, Excalidraw keeps its own keys (arrow-nudge etc.).
`Space` collapses/expands the active branch — hold-space canvas panning is
therefore unavailable while a topic is active (scroll-panning and the Hand
tool still work).

## Deferred to v2

| Feature | Note |
| --- | --- |
| `.drawio` support | Via the official draw.io `viewer-static.min.js`, self-hosted; unified model `document → sections → elements` |
| Presentation mode / laser | Competitors start from an editing session; a viewer does not need it for v1 |
| Content search | BetterDraw already has it; the "filing cabinet" niche is unproven |
| Version history | Requires writing files — conflicts with the read-only viewer nature of v1 |
| **Edit mode** | Already available for free in competitors — no need to rebuild it |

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

## Suggested implementation order

1. Scaffold the Tauri v2 app (Rust + frontend) — one window showing a file via `@excalidraw/excalidraw`.
2. Rust file I/O: open/save `.excalidraw`, file association (manual Info.plist), drag-drop, recent files.
3. **Tabs + split view** (v1 core) + session restore.
4. Frame navigation + zoom shortcuts (Excalidraw canonical).
5. Export PNG/SVG.
6. Native menu bar + standard macOS keyboard shortcuts.
7. Quick Look extension (separate Swift target).
8. Signed/notarized build + updater + "unofficial" disclaimer.
