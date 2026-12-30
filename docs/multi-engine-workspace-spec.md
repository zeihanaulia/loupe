# Multi-engine visual workspace specification

Status: **Revised draft for review**, 2026-12-29. The architecture direction
and Phase 0 are approved; the complete implementation plan and this contract
are not yet approved.

Implementation increment: `app/src/lib/documentFormats.ts` registers the
existing Excalidraw parser and serializer behind a format-only interface.
The current document store uses it without changing its save, draft or
conflict handling. It does not yet implement the full lifecycle/capability
contract (mount/dispose, events, history) described below.

Update: Mermaid (`.mmd`, `.mermaid`) is now a registered second format with a source-only
editor wired through the same document store (open/edit/save/reopen, drafts,
conflicts, read-only secondary views). Native text round-trip is implemented.
An optional offline preview supports only linear TD/TB/BT/LR/RL flowcharts with plain
node labels; unsupported syntax is rejected without changing source. This is
not a full Mermaid renderer or syntax validator. BPMN/DMN/React Flow remain
unimplemented.

Native file-open dispatch and the macOS bundle association now include `.mmd`
alongside `.excalidraw`; Rust unit tests cover the extension gate and bundle
configuration. Actual Finder association and native events remain unverified.

## Objective and scope

Extend Loupe's existing Tauri 2, React and Excalidraw workspace into an
offline-first visual architecture and process modeling workspace. Existing
`.excalidraw` files, mind maps, multi-tab editing and split views must remain
usable without conversion or destructive migration.

Requested capabilities:

- Pluggable editors sharing the document lifecycle, tab and split workspace.
- Structured architecture and C4 with `@xyflow/react` and the existing
  `elkjs`: semantic technology nodes, versions, environments, ports, metadata,
  routed edges and hierarchical drill-down.
- An offline, searchable, draggable technology asset registry, usable from
  both architecture and Excalidraw editors. Include Iconify, Devicon,
  Simple Icons, SVG Logos and official AWS, Azure and GCP collections only
  after source, version, license, redistribution and brand-use review.
  Large collections are optional downloads, not built into the app. Show the
  source, size and license information before an explicit per-pack download;
  installed packs work offline.
- Scenario-based illustrative animation using GSAP, SVG and XState: moving
  packets, highlights, conditions, parallel paths, errors, retries, failover,
  editor and timeline with play, pause, seek, step, replay and speed.
- BPMN editing, token simulation, linting and XML round-trip with the requested
  bpmn-js family; DMN editing through dmn-js; Mermaid text-based diagrams.
- Type-aware open, save, file association, cross-document links and SVG/PNG
  export; animated GIF/video export follows static export.

Animation is **illustrative**, not executable infrastructure simulation or
measured system behavior. UI, files and exports must not imply otherwise.

## Current baseline and assumptions

- `app/src/types.ts` and `app/src/store/documents.ts` currently model
  Excalidraw scenes directly. `app/src/lib/actions.ts` exports Excalidraw
  directly. Do not pretend these are already engine-independent.
- `app/src-tauri/tauri.conf.json` currently associates `.excalidraw`.
  Existing path canonicalization, conflict checks, drafts and atomic writes
  are safety constraints, not optional conveniences.
- `elkjs` is already a dependency. Other requested packages must be added only
  when their increment actually needs them, after compatibility/license review.
- Retain native formats per engine, not a universal converted model:
  `.excalidraw`, `.bpmn`, `.dmn` and `.mmd`; `.drawio` is a future adapter.
  `.loupe.json` is the **proposed, not finalized** architecture extension.
  Its schema, migrations and unknown-field policy require review before write
  support. Future versions must fail safely; never silently discard data.
- The existing workspace uses one split orientation for the whole panel
  group; it does not yet implement arbitrary VS Code-style nested splits.
- Native tests must be isolated from real app data and files. The existing
  `app/scripts/native-smoke.sh` is unsafe for a user session and is not the
  verification method until replaced or isolated.

## Candidate architecture, subject to review

1. Separate shared document identity, file/version/conflict and dirty
   lifecycle from engine-owned content. Introduce typed engine adapters for
   format detection, validation, editing, serialization and supported
   exports. Do not introduce a second persistence path that bypasses safety.
2. Select an editor from a registered document kind at the pane boundary.
   Keep one backing document per canonical file and independent per-pane
   state. Different engines must coexist in one workspace and split view.
3. Detect using explicit native extension and validated content; ambiguous,
   unknown, malformed or unsupported-version files must fail visibly without
   altering or overwriting the source. MIME/extension alone is not validation.
4. Keep C4 hierarchy, stable IDs, ports and scenario data as semantic data;
   layout positions and rendering are projections rather than the sole model.
   Preserve extension data during save and reject incompatible future versions.
5. Model links as explicit document and target references. Resolve broken or
   moved targets visibly; never open arbitrary paths or external URLs without
   the existing platform security policy and user intent.
6. Treat assets as licensed offline data with provenance and attribution,
   bounded import, safe SVG handling and engine-specific insertion adapters.
7. Isolate engine styles, keyboard/focus handlers, lifecycle and lazy loading.
   Check native WKWebView behavior and memory usage with multiple panes.

These are design targets, not claims of existing behavior.

## Document session and adapter contract

One authoritative session owns each canonical file's content, revision, dirty
state and persistence. Document-scoped history is owned by the session/engine
integration; do **not** force one global undo implementation on all engines.
Views own zoom, pan, selection and viewport; workspace state owns tabs,
splits and focus. Each write is revision-aware and serialized through the
session; stale edits must be rejected or reconciled without silent loss.
If an engine cannot safely synchronize editable views, allow only one editable
view and make secondary views read-only until proven safe. The exact merge and
history policy is a design decision per adapter, not a claim about current code.

The following is a capability-oriented **draft contract**, not a finalized
TypeScript interface. React engines may mount via components rather than
imperative DOM; session ownership must not be bypassed by `serialize`.

```ts
interface EditorAdapter {
  readonly id: string;
  readonly capabilities: EditorCapabilities;
  mount(container: HTMLElement): void;
  load(document: DocumentSnapshot): Promise<void>;
  serialize(): Promise<DocumentSnapshot>;
  execute(command: EditorCommand): Promise<void>;
  subscribe(listener: EditorEventListener): Unsubscribe;
  export(options: ExportOptions): Promise<ExportResult>;
  dispose(): void;
}
```

Capabilities govern active-editor toolbar/menu availability, editing,
structured graphs, validation, source editing, exports, animation and
engine-specific undo/redo. The API must define mount/load/dispose ordering,
async errors, cancellation, event ownership and revision checks before code.
BPMN token simulation and illustrative architecture playback are distinct.

## Architecture scenarios and references

The persistent scenario definition is data, not executable JavaScript or a
GSAP configuration: an architecture document contains graph nodes, edges,
groups/boundaries and scenarios with typed steps, conditions, parallel groups
and illustrative timing. GSAP renders the projection; XState manages runtime
state; the playback timeline provides deterministic seek/replay. Define the
versioned schema, validation, migration, time semantics and safe limits before
implementation; external telemetry is never inferred from synthetic timing.

Cross-document references should carry a stable document ID, relative path and
optional stable target element ID. Define collision, move/rename, permission
and missing-target recovery behavior before enabling resolution. Never follow
arbitrary local or external paths without an explicit security policy.

Phase 1 assets must be embedded or otherwise self-contained in the saved
Excalidraw document so it can be opened on another machine. Asset import
requires provenance, license/brand review, SVG sanitization, bounded resource
use and offline operation. Favorites and recent items must not require network.
Optional pack downloads require explicit user action, verified integrity,
safe extraction and bounded storage; no remote icon service is used at
render time. Vendor packs are distributed only under their applicable terms.

## Acceptance criteria

- **Regression:** representative existing Excalidraw files and mind maps open,
  edit, save, reopen, undo and export without loss; same-document split views
  synchronize edits while preserving independent zoom and focus.
- **Document safety:** every supported engine handles open/save/save-as,
  changes on disk, canceled writes, recovery and close with no silent loss.
  Unknown formats and newer schemas never overwrite source files.
- **Mixed engines:** open at least two different supported file types in tabs
  and split panes, edit independently, save and restore the workspace natively.
- **Architecture/C4:** create/edit/reopen metadata and ports, route edges,
  drill down and back while retaining semantic relationships and stable IDs.
- **Assets:** search and insert offline in both engines; attribution and
  applicable licensing/brand restrictions are recorded and honored.
- **Animation:** scenario states and controls work deterministically, including
  seek and replay, and are clearly labeled illustrative; exported animations
  must not claim measured timing.
- **BPMN/DMN/Mermaid:** supported native source formats round-trip without
  silently dropping extensions; validation errors remain actionable.
  BPMN token simulation is explicitly distinct from architecture animation.
- **Native:** Finder association, mixed-engine editing, split, save, conflict,
  reopen and exports are tested in an isolated macOS instance with fixtures.

Observable verification gates:

| Case | Required evidence |
| --- | --- |
| Open then close without editing | Original file bytes are identical |
| Edit/save/reopen | Metadata, unknown supported fields and embedded assets survive |
| Same-file split | Concurrent or stale edits do not silently lose updates |
| Mixed-engine split | Separate documents remain independently editable and savable |
| Undo | Active document history does not modify another document |
| External modification | Conflict detected before overwrite |
| Offline assets | Search and insertion work with networking disabled |
| Replay | Same scenario inputs produce the same event sequence |
| Invalid BPMN | Actionable error, source remains unmodified |
| Crash recovery | Unsaved work recovered in isolated native test |
| Design | No unapproved component/token deviations; recorded HIG review |
| Performance | Compare startup, frame time/FPS, interaction latency and peak memory against a recorded pre-change baseline for small, 5,000-element and mixed-pane fixtures |

Performance numbers are not yet established. Record hardware, OS, dataset,
sample count and measurement method; set thresholds only after the baseline
and review rather than inventing targets.

## Commands and project structure

Run from `app/`:

```sh
npm run test
npm run test:e2e
npm run build
cargo test --manifest-path src-tauri/Cargo.toml --lib
npm run tauri build -- --bundles app
```

Current source is under `app/src/`, native code under `app/src-tauri/`,
browser E2E under `app/tests/e2e/`; colocate unit tests with source. Add engine
and fixture directories incrementally when their ownership is clear. Follow
`DESIGN-SYSTEM.md` for UI and HIG review.

Existing code style example:

```ts
export async function openPaths(paths: string[]): Promise<void> {
  const docs = useDocuments.getState();
  for (const path of paths) {
    await docs.openPath(path);
  }
}
```

## Testing and boundaries

Phase 0 testing uses synthetic fixtures, dedicated test storage, scoped
filesystem access and non-destructive procedures. The user has ruled out VMs,
custom OS sandboxes and additional testing infrastructure for this phase.
Unsafe-to-automate native scenarios remain manual; do not run the existing
production-targeting native smoke script.

- Unit-test detection, validation, migration, serializers and lifecycle;
  contract-test every adapter against the same safety requirements.
- Browser E2E exercises real editor interactions and mixed panes; synthetic
  gestures do not substitute for physical trackpad testing.
- Native tests run with an isolated app identity, data directory and fixtures;
  never kill a user's process or clear the real store.
- Always preserve user changes, handle external modifications explicitly,
  keep source formats compatible, and document license obligations.
- Ask before changes with unresolved file-format or migration decisions, and
  before actions affecting live documents or sessions.
- Never claim simulated animation is telemetry, silently discard unknown data,
  fetch remote assets at runtime, or bypass branch/PR protections.

## Decisions requiring review

1. Final architecture document extension (`.loupe.json` proposed), schema,
   versioning, migration, unknown fields and interoperability.
2. Which external URLs and local cross-document link targets are permitted.
3. License and brand eligibility for each asset pack and any distribution
   constraints of the requested dependencies.
4. Supported BPMN/DMN extension preservation and editor feature boundary.
5. Packaging and platform support for GIF/video export and offline rendering.

See `tasks/plan.md` and `tasks/todo.md` for ordered increments and checkpoints.
