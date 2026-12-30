# Task: document rename & recovery-draft safety (PR #4)

Behavioral task — the evidence is tests, not pixels. The screenshot only shows
the editable title in the top bar that triggers the rename.

What changed:

- macOS rename uses `renamex_np(..., RENAME_EXCL)`: check and move happen in
  **one filesystem operation**, so a concurrent rename or a dangling symlink
  destination can no longer be overwritten.
- Rename is restricted to the same directory and same extension; path
  separators in the title are rejected.
- Save / rename / draft writes are **ordered per document**: an edit arriving
  during a rename is never overwritten by a stale snapshot, an old draft write
  cannot delete the re-keyed draft, and a failed draft transfer keeps the old
  draft and surfaces a warning. Recents failures no longer revert the path.

| Screenshot | Shows |
| --- | --- |
| `02-editor-default.png` | Editable document title (rename entry point) |

Evidence: Rust tests (move, collision, dangling symlink, concurrent rename,
path restrictions) and `phase0-integrity.test.ts` (edits during rename, draft
ordering/aliasing/failure, recents failure, save+close behind a rename).
