# Task: diagrams.net-style editor shell (PR #3, merged `7ee0955`)

Canvas-first shell: compact 44 px top bar with icon-first controls and an
editable document title, left Shapes sidebar, right contextual inspector,
bottom-right zoom pill, bottom status bar.

| Screenshot | Shows |
| --- | --- |
| `01-empty-workspace.png` | Workspace without a document |
| `02-editor-default.png` | Default editor: sidebar + inspector + toolbar + zoom |
| `09-collapsed-panels.png` | Both panels hidden; canvas takes the full width |
| `13-editor-1440x900.png` | Layout holds at 1440×900 without clipping |
| `13-editor-1920x1080.png` | Layout holds at 1920×1080 without clipping |

Known gaps remain documented in `docs/ui-parity/comparison.md` (no page
tabs, undo/redo stays in the engine footer).
