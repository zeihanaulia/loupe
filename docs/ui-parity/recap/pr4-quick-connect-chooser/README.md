# Task: quick connect with an explicit shape choice (PR #4)

Selecting a single supported shape shows four directional handles. Clicking a
handle opens the **What comes next** chooser:

- **Step / Decision / End** create a new connected shape in that direction
  (refused with a message when the space is occupied).
- **Connect to shape** switches to explicit target picking (click a shape on
  the canvas or choose from the keyboard-accessible target list).
- Dragging a handle directly onto a shape still connects immediately.
- The chooser never auto-connects to a nearby shape; Escape cancels without
  touching the document.

Mind-map topics are excluded — they keep their own `+` control.

| Screenshot | Shows |
| --- | --- |
| `15-quick-connect-chooser.png` | The chooser opened from the right handle, source selected |
| `06-shape-selected.png` | Handles visible around a single selected shape |

Covered by the `quick connect …` tests in `editor-shell.spec.ts` (explicit far
target despite a nearer candidate, keyboard selection, created shapes,
undo/redo, cancellation, invalid drops).
