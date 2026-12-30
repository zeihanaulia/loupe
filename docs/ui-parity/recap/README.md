# UI/UX recap — screenshots by merged task

Recaptured from the running application with `tests/e2e/ui-capture.spec.ts`
(Chromium, isolated Vite server on port 5201) after each task was merged.
Every image below was reviewed directly before being committed; a passing test
alone is not visual evidence.

The full state set lives in `docs/ui-parity/after/` (17 states). This folder
groups the same evidence by the task that produced it.

| Folder | Task | Merged via |
| --- | --- | --- |
| [`pr3-editor-shell-parity/`](pr3-editor-shell-parity/) | Compact top bar, sidebar, inspector, zoom pill, responsive shell | PR #3 (`7ee0955`) |
| [`pr4-libraries-search-thumbnails/`](pr4-libraries-search-thumbnails/) | Libraries search + real symbol thumbnails + right-aligned toggles | PR #4 |
| [`pr4-native-shape-drag/`](pr4-native-shape-drag/) | Pointer-based shape drag (Tauri consumes HTML drag in WKWebView) | PR #4 |
| [`pr4-quick-connect-chooser/`](pr4-quick-connect-chooser/) | Quick connect: explicit shape chooser, no auto-connect to a random shape | PR #4 |
| [`pr4-mind-map-controls/`](pr4-mind-map-controls/) | Mind-map topics keep their `+` control; no handle overlap | PR #4 |
| [`pr4-rename-draft-safety/`](pr4-rename-draft-safety/) | Atomic no-overwrite rename + ordered recovery drafts | PR #4 |
| [`shell-states-appearance-mermaid/`](shell-states-appearance-mermaid/) | Inspector states, multi-select, Mermaid, dark/light | PR #3–#4 |

## What these images do not prove

- **Native WKWebView interaction** — all captures come from Chromium. The
  manual native checklist stays in `docs/ui-parity.md`.
- **Reference parity** — the diagrams.net references are kept locally and
  intentionally not committed; the honest component matrix is
  `docs/ui-parity/comparison.md`.
- **Functional behavior** — drag, quick connect, rename and draft ordering are
  proven by the Playwright/Vitest/Rust suites, not by a screenshot.

Regenerate with:

```bash
UI_CAPTURE_DIR=docs/ui-parity/after npx playwright test ui-capture.spec.ts
```
