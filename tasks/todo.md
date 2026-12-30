# Multi-engine workspace tasks

Status: Phase 0 is authorized. All later phases and the architecture contract
remain under review; unchecked items are not implemented.

## Phase 0 — Stabilization and regression

- [x] **0.1 Baseline:** run existing unit/browser tests without touching native
  app data; record commands, results and limitations. Evidence:
  `docs/phase-0-baseline.md`.
- [ ] **0.2 Native isolation design:** specify a test-only bundle identifier,
  app-data root and unique fixture directory; audit single-instance and
  environment leakage. Verify: document paths and prove no live-session access.
  Draft: `docs/phase-0-native-isolation-design.md`; OS enforcement and
  no-live-session access are **not yet proven**, review required.
- [ ] **0.3 Native test safety:** use dedicated fixtures/storage and scoped,
  non-destructive procedures only when independently verified; unsafe native
  scenarios remain manual. No VM, custom sandbox or production smoke script.
- [ ] **0.4 Document integrity:** test no-edit byte identity, metadata/assets,
  save/reopen, recovery, stale concurrent split changes, undo and external
  modification. Verify: browser and isolated native cases with expected bytes.
  D1 has a temporary single-writer/read-only-secondary mitigation with
  browser/store tests; revision-aware reconciliation, concurrency and
  native safety remain unverified. D2 is covered in fake-filesystem tests;
  save and Save As in-flight preservation and same-document save ordering
  have focused tests. Save As rejects a destination already open in another
  document and uses conflict protection for the current file; simultaneous
  cross-path races and native safety remain unverified.
  See `docs/phase-0-baseline.md`.
- [ ] **0.5 Mind map P0 audit:** record shortcut/focus conflicts, layout,
  reparenting, undo and save/reopen findings; do not claim untested support.
- [ ] **0.6 Performance baseline:** measure startup, FPS/frame time, latency
  and peak memory on documented hardware for small and 5,000-element scenes;
  reserve mixed-engine measurement until Phase 2. Record method and samples.
  Hardware recorded; performance measurements **NOT RUN**.

Checkpoint: Phase 0 evidence reviewed; existing smoke script never touches
production data; no later phase proceeds on presumed safety.

## Phase 1 — Technology assets

- [ ] **1.1 Inventory/licenses:** record source, version, license, attribution
  and vendor brand restrictions for each candidate; approve only usable packs.
- [ ] **1.2 Offline registry:** searchable, draggable icons for Excalidraw;
  sanitized, bounded asset handling and self-contained document embedding.
  Large packs must not be bundled: offer explicit optional downloads with
  source, size, license and integrity checks, then work offline.
- [ ] **1.3 Library UX:** custom SVG import, favorites and recents, keyboard
  accessibility, offline and cross-machine document-open tests.
  Local SVG import and a searchable left sidebar with clickable symbol
  previews and drag/drop into editable Excalidraw views are covered by browser
  tests. Bundled Infrastructure, Network and security, and Technology basics groups can be
  enabled or disabled in Libraries; favorites, PNG, downloadable libraries
  and native verification remain pending.
  An explicit-download one-icon Lucide ISC sample now tests the installation
  path; a separate eight-icon Lucide ISC collection now validates each file
  and installs atomically. Production-scale packs and native
  download/storage validation remain.
  A small offline selector searches ten original generic infrastructure
  symbols by name or keyword. A browser fake-filesystem test covers offline
  save and reopen; the full catalog sidebar, vendor technology icons, optional
  pack installation and native/cross-machine verification remain pending.

Checkpoint: assets survive save/reopen on another installation without network.

## Phase 2 — Multi-engine foundation

- [ ] **2.1 Session contract:** single authoritative document per canonical
  file, revision-aware edits, separate view/workspace state; reject stale
  updates or reconcile safely. Fallback to secondary read-only views when an
  engine cannot synchronize edits. Verify concurrency and undo isolation.
- [ ] **2.2 Adapter/format registry:** lifecycle, capabilities, events, history,
  serialization and disposal; native formats, no universal conversion. Verify
  malformed/future versions cannot overwrite their source.
  Registry now dispatches by extension for two formats (Excalidraw +
  Mermaid) and the store uses the resolved format for open/draft/save/reload;
  editor routing by `formatId` is wired. The full lifecycle contract
  (mount/load/dispose, events, per-engine history) is still unimplemented.
- [ ] **2.3 React Flow vertical slice:** after architecture format review,
  create/open, add node/edge, save/reopen, split alongside Excalidraw and
  restore. Verify both documents edit independently in isolated native app.

## Phase 3 — Architecture modeling

- [ ] **3.1 Semantic graph:** typed nodes, tech/version/environment, ports,
  metadata, protocol labels, routed edges and ELK layout; verify round-trip.
- [ ] **3.2 C4 and boundaries:** drill-down, VPC/subnet/cluster/namespace/trust
  and deployment boundaries; verify stable IDs and hierarchy across reload.
- [ ] **3.3 Templates and legend:** add approved templates and an editable
  legend; verify portability, keyboard use and design-system compliance.

## Phase 4 — Animation and presentation

- [ ] **4.1 Scenario schema:** persistent typed steps, conditions, parallel
  groups and timing independent of GSAP/XState. Verify schema and migrations.
- [ ] **4.2 Playback:** implement renderer/runtime separation and timeline
  controls, errors/retries/failover and presentation mode. Verify deterministic
  replay, reduced motion and explicit illustrative labeling.

## Phase 5 — Process modeling

- [ ] **5.1 BPMN:** native XML modeler, properties, moddle, lint and token
  simulation. Verify invalid source and extension round-trip without data loss.
- [ ] **5.2 DMN:** editor and native XML round-trip; verify extensions and
  mixed-pane behavior. BPMN token simulation is not architecture animation.

## Phase 6 — Interoperability and release

- [ ] **6.1 Mermaid:** source editing, validation and native text round-trip.
  Source editing and native text round-trip are implemented and tested
  (open/edit/save/reopen, read-only split, binary rejection, mixed tabs with
  Excalidraw); **syntax validation and diagram rendering are not implemented**,
  and native/KVM verification is pending.
- [ ] **6.2 Links and associations:** stable document/element IDs, relative
  paths, missing-target recovery and safe Finder routing.
- [ ] **6.3 Static exports:** engine-capability SVG/PNG; verify fidelity and
  overwrite protection before animated export.
- [ ] **6.4 GIF/video:** deterministic, clearly illustrative output, offline.
- [ ] **6.5 CLI/schema:** headless agent workflow and versioned JSON schema;
  validate inputs without requiring UI.
- [ ] **6.6 Release review:** isolated native regression, HIG screenshots,
  token enforcement, offline core, accessibility, licensing and performance.

P2 follow-up: Mermaid C4 and Structurizr DSL import. P3: OpenTelemetry trace
visualization, explicitly labeled measured data and never conflated with
illustrative scenarios.
