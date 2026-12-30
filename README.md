# Loupe

**An unofficial macOS-first visual thinking workspace, currently built around
[Excalidraw](https://excalidraw.com) `.excalidraw` files.**

Loupe opens your existing diagrams in one click — from Finder, from a file dialog, or by drag-and-drop — with multi-document tabs, a split editor, an inspector, and a native macOS shell built on the Apple Human Interface Guidelines.

The roadmap extends this editable workspace to technology assets and, later,
multiple architecture and process-modeling engines. A first second engine —
native Mermaid source editing — is implemented; the remaining engines are
planned, not yet implemented; see `ROADMAP.md` and
`docs/multi-engine-workspace-spec.md`.

> ⚠️ **Unofficial.** Loupe is not affiliated with, endorsed by, or sponsored by the Excalidraw project or Excalidraw s.r.o.

## Features

- **Open from anywhere** — double-click a `.excalidraw` file (file association), drag-and-drop, native open dialog, paste from clipboard. Opening a second file reuses the running app (single instance); opening an already-open file focuses its existing tab.
- **Multi-document workspace** — tabs with filenames and unsaved-change indicators, reorder by drag-and-drop, move tabs between editor groups, split horizontally/vertical, resize/merge/close groups, multiple synchronized views of the same document, independent zoom/pan per pane, undo/redo history preserved when switching tabs, full workspace restore after restart.
- **Native macOS integration** — native menus (File/Edit/View/Window with Open Recent), platform keyboard shortcuts, `.excalidraw` file association (`CFBundleDocumentTypes` + `UTImportedTypeDeclarations`), cold-start and running-instance file-open handling.
- **Document integrity** — official Excalidraw load/restore/serialize APIs, atomic file writes (temp + fsync + rename), crash-recovery drafts, unsaved-change confirmation, and external-modification detection that **never silently overwrites**.
- **Inspector** — document info, selection details (type/position/size/colors), and a canvas background palette (7 light + 2 non-black dark colors) with one-click cycle/reset from the context menu.
- **Appearance** — System / Light / Dark without touching system settings (View ▸ Appearance, or right-click the canvas). The canvas is WYSIWYG: Excalidraw's dark-mode inversion filter is disabled.
- **Export** — PNG and SVG.
- **Local SVG import** — validates and sanitizes an SVG before embedding it
  into the active editable Excalidraw document. The technology catalog and
  optional downloadable packs are not implemented yet.
- **Shapes sidebar** — search ten unbranded infrastructure/technology symbols and click
  or drag them onto an editable Excalidraw canvas. SVG import is also in the
  sidebar; inserted symbols are embedded on save. More shapes lets you enable
  the bundled Infrastructure, Network and security, and Technology basics
  groups offline. Technology basics contains three original MIT-licensed SVGs;
  their source, byte sizes and SHA-256 values are tracked in the local manifest.
  An optional Lucide infrastructure collection (eight icons, ISC) can be
  installed explicitly; each SVG is checked before local storage and the
  collection works offline afterward. A separate five-icon Devicon technology
  collection and six-icon Devicon operations collection are available by
  explicit download under the repository's MIT license. Brand trademarks
  remain with their owners; follow their policies.
  Full vendor packs are not yet available.
- **Mermaid source editor (`.mmd`)** — second engine: open, edit, save and
  reopen native Mermaid source through the same document lifecycle (drafts,
  conflict detection, read-only split views). Source only — diagram rendering
  and syntax validation are not implemented yet; PNG/SVG export stays
  Excalidraw-only.
- **Offline core** — document editing and bundled assets must work without a
  network. Future updates or optional downloads require explicit user action.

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
```

Do not run `scripts/native-smoke.sh` against a user session: it can modify the
real app store and terminate Loupe. An isolated native harness is planned.

## Testing

The project is verified at four levels:

1. **Unit (Vitest)** — document store, workspace/tabs/split, `.excalidraw` round-trip via the official Excalidraw APIs, external-modification protection, crash-recovery drafts.
2. **E2E (Playwright)** — open/split/drag/resize/edit/save/restore, inspector, contextual menus, PNG/SVG export, appearance switching, canvas background palette, never-overwrite protection, offline behavior.
3. **Rust (`cargo test`)** — the real `save_text_atomic` / `save_bytes_b64` / `file_info` command functions against a real filesystem (atomicity, no temp leftovers, mtime detection).
4. **Native** — an isolated harness is required before treating native
   open/split/save/recovery results as current evidence.

## Design

The UI strictly follows [`DESIGN-SYSTEM.md`](DESIGN-SYSTEM.md), which is based on the [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/getting-started) and reviewed against the HIG as of December 28, 2026. Tokens live in `app/src/styles/tokens.css` (light, dark, and increased-contrast variants).

## License & attribution

- **Loupe's own code** is released under the [MIT License](LICENSE).
- **Third-party dependencies:** the examples below do not replace an audit of
  every dependency, bundled asset, license and brand restriction:
  - [`@excalidraw/excalidraw`](https://github.com/excalidraw/excalidraw) — MIT © Excalidraw contributors
  - [Tauri](https://github.com/tauri-apps/tauri) — MIT / Apache-2.0 © Tauri Programme contributors
  - [React](https://github.com/facebook/react), [Zustand](https://github.com/pmndrs/zustand), [react-resizable-panels](https://github.com/bvaughn/react-resizable-panels), [dnd-kit](https://github.com/clauderic/dnd-kit), [Vite](https://github.com/vitejs/vite) — MIT
  - [Playwright](https://github.com/microsoft/playwright) — Apache-2.0
- **Trademarks:** Excalidraw is a trademark of its respective owners. Loupe is an independent, unofficial tool; see the in-app disclaimer.
