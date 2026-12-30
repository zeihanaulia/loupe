# AGENTS.md — Loupe

## About this project

**Loupe** is a macOS-first visual thinking workspace. The existing app opens
and edits `.excalidraw` documents and mind maps; the approved product direction
extends it incrementally to a multi-engine architecture and process workspace.
Planned capabilities are not claims of current implementation.

Status: an initial Excalidraw app exists (see `app/`); native compatibility
and document integrity still need the Phase 0 audit. Stack: **Tauri v2 +
Rust** with a React frontend in WKWebView.

| File | Role |
| --- | --- |
| `app/` | Tauri v2 + React + `@excalidraw/excalidraw` app — unit tests (Vitest), e2e (Playwright), native smoke test (`app/scripts/native-smoke.sh`) |
| `DESIGN-SYSTEM.md` | **Single source of truth** for visual & interaction decisions (based on Apple HIG) — tokens are mapped to `app/src/styles/tokens.css` |
| `ROADMAP.md` | Historical and planned milestones; see `docs/multi-engine-workspace-spec.md` for the draft architecture contract and `tasks/` for phases and gates |
| `.opencode/skills/` | Project-local OpenCode skills (see §Skills) |

## Mandatory rules

1. **All UI work must follow `DESIGN-SYSTEM.md`.** Before writing any code or design that shows an interface, read that document (or load the `hig-design-system` skill). Never introduce a new token, color, size, or component pattern without adding it to `DESIGN-SYSTEM.md` first.
2. **Never hard-code raw colors/sizes** — always go through the tokens in `DESIGN-SYSTEM.md` §2–§5.
3. **Before declaring a screen/feature done**, run the `hig-ui-review` checklist (`DESIGN-SYSTEM.md` §9: contrast, keyboard, dark mode, etc.).
4. For specific HIG specification questions not covered by the document, use the `hig-lookup` skill (fetches directly from developer.apple.com) — never invent numbers.
5. For `.excalidraw` file structure/format, use the `excalidraw-format` skill.

## Skills (`.opencode/skills/`)

| ID | When to use |
| --- | --- |
| `hig-design-system` | Whenever touching UI — loads & applies the project design system |
| `hig-ui-review` | Review gate before declaring a UI screen/feature complete |
| `hig-lookup` | When an official HIG spec (color, typography, layout, material) is needed that the document does not cover |
| `excalidraw-format` | When reading/writing/parsing `.excalidraw` files |

Load with the `skill` tool (or mention `@skill-id` in a prompt).

## Conventions

- Language: **English** for all repository documentation and code; commit messages in English.
- Significant architecture/design decisions are recorded in `DESIGN-SYSTEM.md` or `docs/`, not only in commit messages.
- Folder structure:

```
loupe/
├── AGENTS.md            ← this file
├── DESIGN-SYSTEM.md     ← design source of truth
├── ROADMAP.md           ← v1/v2 scope + stack decisions
├── .opencode/skills/    ← project OpenCode skills
└── app/                 ← Tauri app (code, tests, build)
    ├── src/             ← React + TS (stores, components, lib, mindmap engine)
    ├── src-tauri/       ← Rust (atomic file I/O, menus, file association)
    ├── tests/e2e/       ← Playwright
    └── scripts/         ← gen-icon, native-smoke
```

## Key commands (`app/`)

- `npm run test` — unit tests (Vitest)
- `npm run test:e2e` — Playwright e2e (starts the dev server automatically on port 5199)
- `npm run tauri build -- --bundles app` — build the .app bundle
- **Do not run `zsh scripts/native-smoke.sh` against a user session:** it can
  modify real application data and terminate Loupe. Use it only after an
  isolated test harness has been implemented and verified.
