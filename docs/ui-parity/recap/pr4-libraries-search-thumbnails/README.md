# Task: Libraries search, thumbnails and toggles (PR #4)

- Permanent **Search libraries** field filtering bundled and optional rows
  without changing activation state.
- Bundled rows show **real previews of the symbols they contain** (not
  placeholder icons), with right-aligned checkboxes.
- Optional packs stay behind **Install** with provenance, license, size and
  collapsible SHA-256 checksums.

| Screenshot | Shows |
| --- | --- |
| `04-libraries.png` | Light Libraries view at 1280×800 |
| `14-libraries-dark-1920x1080.png` | Dark Libraries view with the inspector open at 1920×1080 |

Functionally covered by `shapes-sidebar.spec.ts` and `optional-pack.spec.ts`
(search, activation persistence, offline install, checksum verification, and
"disabling a library never removes an inserted shape").
