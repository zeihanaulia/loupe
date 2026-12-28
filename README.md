# Loupe

**An unofficial macOS-first desktop viewer (and editor) for [Excalidraw](https://excalidraw.com) `.excalidraw` files.**

Loupe opens your existing diagrams in one click — from Finder, from a file dialog, or by drag-and-drop — with multi-document tabs, a split editor, an inspector, and a native macOS shell built on the Apple Human Interface Guidelines.

> ⚠️ **Unofficial.** Loupe is not affiliated with, endorsed by, or sponsored by the Excalidraw project or Excalidraw s.r.o.

## Features

- **Open from anywhere** — double-click a `.excalidraw` file (file association), drag-and-drop, native open dialog, paste from clipboard. Opening a second file reuses the running app (single instance); opening an already-open file focuses its existing tab.
- **Multi-document workspace** — tabs with filenames and unsaved-change indicators, reorder by drag-and-drop, move tabs between editor groups, split horizontally/vertical, resize/merge/close groups, multiple synchronized views of the same document, independent zoom/pan per pane, undo/redo history preserved when switching tabs, full workspace restore after restart.
- **Native macOS integration** — native menus (File/Edit/View/Window with Open Recent), platform keyboard shortcuts, `.excalidraw` file association (`CFBundleDocumentTypes` + `UTImportedTypeDeclarations`), cold-start and running-instance file-open handling.
- **Document integrity** — official Excalidraw load/restore/serialize APIs, atomic file writes (temp + fsync + rename), crash-recovery drafts, unsaved-change confirmation, and external-modification detection that **never silently overwrites**.
- **Inspector** — document info, selection details (type/position/size/colors), and a canvas background palette (7 light + 2 non-black dark colors) with one-click cycle/reset from the context menu.
- **Appearance** — System / Light / Dark without touching system settings (View ▸ Appearance, or right-click the canvas). The canvas is WYSIWYG: Excalidraw's dark-mode inversion filter is disabled.
- **Export** — PNG and SVG.
- **Offline** — zero network requests; everything lives on your disk.

## Tech stack

| Layer | Choice |
| --- | --- |
| Desktop shell | [Tauri 2](https://tauri.app) + Rust |
| UI | React 19 + TypeScript + Vite |
| Diagram engine | [`@excalidraw/excalidraw`](https://github.com/excalidraw/excalidraw) 0.18 (MIT) |
| State | [Zustand](https://github.com/pmndrs/zustand) |
| Split panes | [react-resizable-panels](https://github.com/bvaughn/react-resizable-panels) |
| Tab drag & drop | [dnd-kit](https://github.com/clauderic/dnd-kit) |
| Tests | Vitest (unit) · Playwright (e2e) · Rust `cargo test` · native smoke script |

## Project layout

```
loupe/
├── AGENTS.md            # Agent instructions (single source of truth rules)
├── DESIGN-SYSTEM.md     # Design system based on Apple HIG
├── ROADMAP.md           # v1/v2 scope + finalized stack decisions
├── .opencode/skills/    # Project-local OpenCode skills
└── app/                 # The Tauri application
    ├── src/             # React + TS (stores, components, lib)
    ├── src-tauri/       # Rust (atomic file I/O, menus, file association)
    ├── tests/e2e/       # Playwright specs
    └── scripts/         # gen-icon, native smoke test
```

## Getting started

Prerequisites: **Node.js ≥ 22**, **Rust toolchain** ([rustup](https://rustup.rs)), macOS.

```bash
cd app
npm install

npm run dev              # web dev server on http://127.0.0.1:5199
npm run tauri dev        # native app in dev mode

npm run test             # unit tests (Vitest)
npm run test:e2e         # e2e tests (Playwright)
npm run tauri build -- --bundles app   # build Loupe.app
zsh scripts/native-smoke.sh            # native smoke test against the built app
```

## Testing

The project is verified at four levels:

1. **Unit (Vitest, 37 tests)** — document store, workspace/tabs/split, `.excalidraw` round-trip via the official Excalidraw APIs, external-modification protection, crash-recovery drafts.
2. **E2E (Playwright, 8 tests)** — open/split/drag/resize/edit/save/restore, inspector, contextual menus, PNG/SVG export, appearance switching, canvas background palette, never-overwrite protection, offline guarantee.
3. **Rust (`cargo test`)** — the real `save_text_atomic` / `save_bytes_b64` / `file_info` command functions against a real filesystem (atomicity, no temp leftovers, mtime detection).
4. **Native smoke (`scripts/native-smoke.sh`)** — the bundled `Loupe.app`: cold-start file open, running-instance single-instance forwarding, two documents in separate tabs, clean quit, and a full open → edit → save cycle through the Rust atomic-write path.

## Design

The UI strictly follows [`DESIGN-SYSTEM.md`](DESIGN-SYSTEM.md), which is based on the [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/getting-started) and reviewed against the HIG as of December 28, 2026. Tokens live in `app/src/styles/tokens.css` (light, dark, and increased-contrast variants).

## License & attribution

- **Loupe's own code** is released under the [MIT License](LICENSE).
- **Third-party dependencies** are all permissively licensed (MIT / Apache-2.0) — no license conflicts:
  - [`@excalidraw/excalidraw`](https://github.com/excalidraw/excalidraw) — MIT © Excalidraw contributors
  - [Tauri](https://github.com/tauri-apps/tauri) — MIT / Apache-2.0 © Tauri Programme contributors
  - [React](https://github.com/facebook/react), [Zustand](https://github.com/pmndrs/zustand), [react-resizable-panels](https://github.com/bvaughn/react-resizable-panels), [dnd-kit](https://github.com/clauderic/dnd-kit), [Vite](https://github.com/vitejs/vite) — MIT
  - [Playwright](https://github.com/microsoft/playwright) — Apache-2.0
- **Trademarks:** Excalidraw is a trademark of its respective owners. Loupe is an independent, unofficial tool; see the in-app disclaimer.
