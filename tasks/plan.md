# Multi-engine workspace implementation plan

Status: **Request changes**; Phase 0 safety/regression is authorized. The
architecture direction is approved, not the complete implementation plan.
Contract: `docs/multi-engine-workspace-spec.md`.

> **Authorization note (2026-12-30, pre-merge audit).** The repository owner
> explicitly directed finalizing and merging the existing branch
> (`feat/multi-engine-workspace`) via a reviewed PR after a full audit. This
> merges the already-implemented slices (shape libraries, optional packs,
> Mermaid source engine + limited preview, format registry) under that
> instruction; it is **not** a self-granted checkpoint pass. The checkpoints
> below (0.2–0.6 and the Phase 1 plan review) remain OPEN: nothing beyond the
> merged slices — and no further Phase 2+ engine work — is authorized by this
> merge. New engines must still go through their checkpoint review first.

## Dependency order

0. **Stabilization:** application integrity and regression, proportionate
   native test safety, manual native checks where automation is unsafe, and
   reproducible performance evidence. No VM or custom OS sandbox.
1. **Technology assets:** license-audited offline registry and embedded assets
   in Excalidraw, plus search, drag, custom SVG, favorites and recents.
2. **Multi-engine foundation:** authoritative document session, explicit
   adapter capabilities and format registry. The second engine is a minimal
   React Flow architecture editor: create/open, add node/edge, save/reopen,
   split alongside Excalidraw, and restore workspace. This slice includes the
   minimal graph editor; it does not depend on Phase 3's full graph features.
3. **Architecture modeling:** XYFlow/ELK, typed nodes and ports, boundaries,
   C4 hierarchy, templates, legend and protocol labels.
4. **Animation and presentation:** semantic persistent scenarios, XState
   runtime, GSAP/SVG rendering and deterministic timeline/presentation.
5. **Process modeling:** BPMN modeler, token simulation, validation and DMN.
6. **Interoperability/release:** Mermaid, type-aware associations, links, CLI
   and exports; static SVG/PNG precede GIF/video.

Phase 1 precedes Phase 2 but is not authorized until this revised plan and the
asset/license boundary are reviewed. Future Structurizr DSL and Mermaid C4
import are P2; OpenTelemetry trace visualization is P3 and must be clearly
distinguished from synthetic scenarios.

Every stage is a reviewable branch/PR; do not bypass protected `main`.
Sequence later engines by an agreed vertical slice rather than installing the
whole stack up front. Dependency and asset license review precedes inclusion.

## Checkpoints

- **Safety:** isolated native fixture harness proven not to touch user stores;
  baseline browser and native Excalidraw regression checks recorded.
- **Foundation:** existing format and split behavior preserved, unsupported
  content rejected safely, no destructive migration.
- **Mixed-engine:** two different formats simultaneously editable, savable
  and restorable in a native split with conflict/recovery coverage.
- **Architecture:** C4, ports, layout, assets and animation save/reopen and
  export verified; animation explicitly illustrative.
- **Process and release:** BPMN/DMN/Mermaid round-trip verified; static then
  animated exports tested; license, accessibility and offline audits pass.

## Risks

- Cross-view edits and engine-specific undo/focus can corrupt content if the
  document lifecycle is generalized without end-to-end regression tests.
- XML extensions and unknown JSON fields can be silently dropped by editors;
  preserve them or reject unsupported documents without writing.
- Mixed engines may conflict over CSS, keyboard events, DOM globals or
  WKWebView resources; lazy loading and real native split testing are required.
- Icon names, redistribution rights and vendor brand restrictions are not
  interchangeable with a package's general license.
- Native file associations and single-instance behavior can interact with real
  user data; test under an isolated identifier, never via the current smoke
  script.

Detailed tasks and acceptance criteria are in `tasks/todo.md`.
