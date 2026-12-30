# Phase 0 baseline — 2026-12-29

## Latest application-level update

Pre-merge audit (2026-12-30, code review + security review). Resolved:
(P1) crash-recovery drafts are now written through a Rust command using the
same temp+fsync+rename path as document saves, and an unreadable draft no
longer blocks opening the file — a dialog offers opening from disk (draft
removed on consent, preserved on cancel); (P2) `canEditView` is fail-closed
for unknown view ids (regression-tested; the old fail-open hole had leaked
into four race tests, which now use real editable-tab ids); (P2) Save As
always deletes the superseded draft at the old path; (P2) the pane registry
unregisters unconditionally on unmount (no per-tab API leak); (P2) SVG
import on a non-Excalidraw document shows an error instead of a silent
no-op; (P2) `read_text` refuses files above 64 MB before buffering; plus
smaller fixes (smoke hook gated to dev builds via the real editable tab,
`data-readonly` on Mermaid panes, sanitize-from-serialized-DOM, HTML5 drop
fallback routes `.mmd`/`.mermaid`, `--type-code-line-height` token,
association role Editor). Deferred as follow-ups (documented in the merge
PR): Tauri CSP + IPC command scoping, per-format save filters, optional-pack
removal UI, draft-key hashing, pack-installer dedup, and the inherited
`@excalidraw/excalidraw` npm advisories. Native WKWebView verification
remains NOT RUN per `phase-0-native-isolation-design.md`.

The bundled Infrastructure library adds six generic, unbranded symbols:
virtual machine, object storage, cloud function, cluster, monitoring and
cache. Existing infrastructure selections automatically include them, so no
preference change is needed. Unit tests cover keyword lookup for all six;
Chromium tests cover offline click, drag and embedded save with an existing
selection. They are static images, not semantic cloud resources. Native UI
and the full accessibility review remain unverified.

General now includes a rounded rectangle inserted as a native Excalidraw
rectangle with roundness, not an embedded image. Chromium tests cover offline
click and drag, saved native properties and read-only split protection.
Native UI and a full accessibility review remain unverified.

The General sidebar group now inserts a native Excalidraw text element through
click or drag. Chromium tests cover editing its content, persistence without
embedded images, centering at the drop point and rejection on a read-only
split. The inserted default text is edited using Excalidraw's existing text
editor. Native UI and full accessibility review remain unverified.

The limited Mermaid preview additionally supports `RL` and `BT` direction.
Browser tests check node positions, arrow direction and horizontal scrolling
for a long right-to-left chain. Preview still rejects branches and cycles and
is not a complete Mermaid renderer; native UI and accessibility are unverified.

The bundled Flowchart library now includes six additional static symbols:
manual input, preparation, off-page connector, internal storage, stored data
and display. Existing Flowchart selections automatically include them. Tests
cover keyword lookup for all six, and Chromium covers offline click, drag and
embedded save with an existing selection. Native UI and full accessibility
review remain unverified; the symbols are images, not semantic nodes.

The bundled Network devices library adds six original, unbranded SVG symbols:
router, network switch, wireless access point, laptop, mobile device and load
balancer. Existing saved library choices are preserved; users can enable the
new group via More shapes. Chromium tests cover keyword search, click, drag,
offline embedded saves, no external requests and selection persistence. The
symbols are static images, not semantic network nodes. Native interaction and
the full accessibility review remain unverified.

The limited Mermaid preview also accepts `TB` as top-to-bottom, a standalone
node, and chains with multiple arrows on one line. It remains limited to one
linear chain of at most 30 nodes; branching and cycles are rejected. Browser
tests cover these forms offline; native UI and accessibility remain unverified.

Mermaid source panes provide an optional offline preview for a deliberately
limited subset: a single linear flowchart with TD or LR direction and plain
node labels. The parser bounds source length and node count, rejects other
syntax instead of showing an incomplete diagram, and renders text through
React rather than interpreting markup. Chromium tests cover offline preview,
live editing, rejected markup and unchanged source saving. This is not full
Mermaid rendering or syntax validation; native UI and accessibility review
remain unverified.

Mermaid source documents additionally accept the `.mermaid` extension,
including case-insensitive detection, open/save dialog filters, native dispatch
and bundle association. Save As between `.mmd` and `.mermaid` preserves text
without conversion; Chromium tests cover editing, saving a copy and reopening.
Rust tests cover the native extension filter and association configuration.
Finder and native dialog behavior remain unverified.

Save As now rejects destination extensions that do not match the document's
native format, checking both the selected path and its canonical target before
writing. Tests cover Mermaid and Excalidraw cross-format destinations, an
extension-mismatched alias, and a Mermaid copy in the browser fake filesystem.
This is not format conversion; native save-dialog behavior remains unverified.

Native file-open delivery now accepts `.mmd` in cold-start, single-instance,
Open Recent and macOS opened-event paths, and the bundle declares an `.mmd`
association. Rust unit tests cover the filter and configuration; a browser
integration test covers the open-dialog-to-save flow using a fake filesystem.
Finder registration and actual native events have not been tested.

The bundled UML basics library provides six static SVG symbols: actor, class,
use case, package, component and note. Existing saved library choices remain
unchanged; enable UML basics through More shapes if it is not selected. These
are embedded images, not semantic UML elements with editable compartments.
Chromium tests cover offline search, click, drag, save and library selection
persistence. Native interaction and a full accessibility review are unverified.

The bundled Flowchart library adds six generic SVG symbols: start/end,
input/output, document, predefined process, manual operation and delay.
Existing library preferences are preserved; users with saved preferences can
enable Flowchart in More shapes. These symbols are embedded images, not
editable semantic flowchart nodes. Chromium tests cover keyword search,
offline click/drag and save, and library selection persistence. Native UI
and a full accessibility review remain unverified.

The sidebar now includes an always-available General group with rectangle,
ellipse and diamond. These insert editable Excalidraw elements rather than
embedded images. Chromium tests cover search, click, drag, saved element types
and rejection on a read-only split. Native interaction and the complete HIG
accessibility review remain unverified.

General also includes native line and arrow elements, available offline through
search, click or drag. Their persisted geometry and arrowhead are tested in
Chromium; Excalidraw may adjust arrow points during scene updates. Connecting
arrows to shapes and native WKWebView interaction have not been verified here.

The separately installed Devicon operations collection adds Git, TypeScript,
NGINX, Redis, Grafana and Prometheus (10,724 source bytes). It shares the
bounded per-asset hash/sanitization and atomic localStorage installation
mechanism with the existing Devicon technology collection, but has a separate
storage key so existing installations are not replaced. Chromium tests
intercept pinned URLs and exercise failed integrity, offline drag/save and
reload. The repository MIT license is included; individual trademark policies
still apply. Native download/storage and individual brand clearance remain
unverified.

An explicitly downloaded Devicon v2.18.0 subset adds Docker, Kubernetes,
PostgreSQL, Node.js and Python (26,687 source bytes). Upstream repository
LICENSE is MIT (copyright 2015 konpa), included in
`app/public/licenses/devicon-MIT.txt`; upstream README says logos remain the
property of their owners and must follow brand policies. Individual pinned
source URLs, sizes and SHA-256 values are recorded in
`app/src/store/deviconCollection.ts`. These are fetched only on user action;
no logos are bundled. Chromium tests use previously researched fixtures and
test failed integrity, complete install, offline drag/save and corruption
on reload. Native download/storage, individual brand-policy clearance and
production-sized packs remain unverified.

The optional Lucide infrastructure collection contains eight icons (3,558
source bytes) from Lucide 0.468.0 under ISC. Each fixed HTTPS URL, size and
SHA-256 is pinned in `app/src/store/lucideCollection.ts`. A complete pack is
published to localStorage only after all assets pass size, hash and SVG
sanitization checks; stored assets are checked again before use. Chromium
fixtures test a failed partial installation, offline drag/save and reload.
The previous one-icon sample remains separately available. This is a small
curated collection, not a full technology/vendor pack; real native download
and durable storage have not been tested.

An optional Lucide 0.468.0 one-icon sample can be explicitly installed from a
pinned HTTPS URL. It displays source, size, license and SHA-256; streamed bytes
are capped, checked against the pinned size and hash, sanitized, then stored
in localStorage. Stored bytes are checked again on load. The ISC notice is in
`app/public/licenses/lucide-ISC.txt`. Chromium tests intercept the download and
cover tampered/oversized data and offline insertion; real native download,
native storage durability, production-sized packs and vendor permissions are
not verified.

Technology basics adds three original unbranded SVGs (Container, API service,
Pipeline), totaling 1,024 bytes. Their per-file source, MIT license, byte
length and SHA-256 are pinned in `app/src/lib/offlineSymbols.ts`; a test
checks the actual source bytes. The MIT notice is included in
`app/public/licenses/loupe-MIT.txt`. These checks are build/test checks, not
runtime validation or a downloaded-pack installer. The earlier research
candidates remain unapproved and are not shipped.

The Shapes sidebar now offers a Libraries view for enabling or disabling
bundled generic groups. Selection is stored in localStorage; a Chromium test
checks filtering, offline insertion, save and selection after reload. This
at that stage did not install packs; native persistence is not yet tested.

Shape previews can be dragged onto an editable Excalidraw canvas. Chromium
tests cover drop positioning, embedded files on save and rejection by a
read-only split. Native WKWebView dragging and mixed-document split behavior
remain unverified.

The symbol selector and SVG import have moved out of the toolbar into a
searchable, collapsible left Shapes sidebar with clickable previews. The
sidebar initially contained seven generic symbols, not vendor libraries; optional library
downloads for full collections remain unimplemented. Browser tests cover search,
insertion, save and sidebar toggle. Native UI and accessibility review remain
pending.

Second engine slice: native Mermaid (`.mmd`) source editing. The format
registry resolves the parser by extension; the shared document store now
carries `formatId` and a debounced `applyText` path, so Mermaid edits reuse
the existing save queue, drafts, dirty tracking and external-conflict checks.
`GroupView` routes tabs to the Mermaid or Excalidraw editor; PNG/SVG export,
canvas background and SVG/symbol insertion are disabled for Mermaid.
Evidence: 112 Vitest (including format round-trip and store open/edit/save/
reopen) and 25 Chromium tests (including mixed Excalidraw+Mermaid tabs and
binary `.mmd` rejection). **Not implemented:** Mermaid rendering/validation,
native WKWebView verification, and cross-machine reopening — browser tests
use the fake filesystem only.

Save As now refuses a destination already open in another document after
canonicalization. Save As to the current canonical path uses the ordinary
external-change confirmation. Fake-filesystem tests cover both cases and an
alias. This is not a cross-document write lock: concurrent opens or Save As
operations targeting the same destination still need separate investigation,
and native filesystem behavior remains unverified.

The document store now calls the existing Excalidraw parser and serializer
through an initial format-only registry. The registry does not add a second
format or alter persistence ownership. Focused tests cover adapter round-trip
and unsupported IDs/versions; the existing store integrity tests cover the
fake-filesystem path.

An initial offline selector contains three original, unbranded infrastructure
symbols. A Chromium test verifies insertion and embedding into saved JSON.
This is not the technology catalog or optional pack installer; native UI,
offline network isolation, accessibility and cross-machine reopening remain
unverified.

The selector now filters symbols by name and reports an empty result. A
Chromium fake-filesystem test disables the browser network after loading the
app, then searches, inserts and saves an embedded SVG without external
requests during that interaction. This does not establish native offline
startup, cross-machine reopening, accessibility or narrow-window behavior.

The selector also searches curated keywords (for example SQL → Database). A
Chromium fake-filesystem test saves, closes and reopens a document offline and
checks the editor's loaded image data against the embedded SVG. This is not a
native filesystem or cross-machine test.

The generic selector now contains seven original symbols, including message
queue, cloud, gateway and firewall. Unit tests check unique IDs and sanitizer
compatibility; a Chromium fake-filesystem test covers queue insertion and
embedding with the network disabled after startup. Vendor icon packs and the
optional pack installer are still not implemented.

The first asset-related increment adds local SVG import with DOMPurify and
strict input checks. Chromium tests cover embedding in saved JSON and rejection
of representative unsafe input. The catalog, optional pack downloader, PNG
import, comprehensive SVG security review and native validation remain pending.
After this increment: 101 Vitest tests, 17 Chromium E2E tests, 5 Rust tests and
TypeScript passed; the macOS bundle built without launching a native test.
`npm audit` reported 17 advisories (2 critical involving Vitest/tinypool);
reachability and remediation have not yet been established. The dependency
install also reported existing React peer-dependency conflicts.

Save and Save As requests are now queued per document. A new fake-filesystem
test held an older save in flight while requesting a newer save; it reproduced
overlapping writes before the change and passes with the queue. This does not
prove cross-document/path alias conflicts, external modification races or
native filesystem durability. Following this change: `npm run test` reported
98 passed; `npm run test:e2e` 15 passed; `npx tsc --noEmit` passed; and a
macOS app bundle built successfully without launching it.

Follow-up: a temporary single-writer fallback was added. The oldest surviving
tab of a document is editable; secondary same-document views are read-only,
synchronize from it and become editable if the original tab closes. The store
rejects changes from registered secondary views; closing a tab flushes pending
changes. This is **not** revision-aware concurrent reconciliation. It is a
temporary restriction, and conflicting/unregistered callers, concurrent saves,
native behavior and crash races require further review.

`npm run test`: 97 ordinary tests passed; `npm run test:e2e`: 15 passed;
`npx tsc --noEmit`: passed; `cargo test --lib`: 5 passed. A macOS app bundle
was built without launching the app or running the unsafe smoke script.
The native UI and physical trackpad remain unverified.

The latest follow-up adds a fake-filesystem regression for edits during
Save As and preserves the newer in-memory edit. `npm run test` reported
97 tests passed, including the still-expected D1 failure; `npm run test:e2e`
passed 15/15 and `npx tsc --noEmit` passed. Concurrent saves, conflicts and
native behavior remain unverified.

The user has ruled out VMs, custom OS sandboxes and additional native testing
infrastructure. `docs/phase-0-native-isolation-design.md` now records the
proportionate fixture/storage approach; earlier sandbox proposals below are
historical, not the current direction. Unsafe native scenarios remain manual.

- **D2 — PASS in unit fake filesystem:** unversioned and versions 1–2 are
  accepted; malformed or other versions are rejected before editing. An
  unreadable/future recovery draft is preserved and opening fails closed.
  This policy is not evidence of compatibility with every real-world file.
- **Save-in-flight snapshot regression — PASS in unit fake filesystem:** an
  edit committed during an earlier save is retained and remains dirty after
  that save finishes. The document also remains open if a newer edit arrives
  during close-and-save. `saveAs`, concurrent saves and external file races
  are not covered by this result.
- **D1 — FAIL / unresolved:** a single pending snapshot still replaces a
  different view's earlier pending edit. The D1 regression remains
  `it.fails`; multi-view safety and revision-aware ownership are not done.
- `npm run test`: 95 reported passed, **including one expected failure**.
  `npm run test:e2e`: 15 passed in Chromium. `npx tsc --noEmit`: passed.
  No native UI or performance result is implied.
- After adding the close-and-save guard, the focused command
  `npx vitest run src/store/phase0-integrity.test.ts` reported 15 passed,
  including the one expected D1 failure. A subsequent `npm run test` reported
  96 passed including that expected failure, and `npx tsc --noEmit` passed.
  The complete Playwright suite was not rerun after that last guard.
- The full application-level shortcut, focus, cross-document undo/redo and
  native persistence audits remain incomplete. No Phase 1 work was started.

## Phase 0 continuation — 2026-12-29

**Overall: NOT RUN / NOT COMPLETE.** Design:
`docs/phase-0-native-isolation-design.md` (proposed, not approved, implemented
or verified). No native harness or production before/after invariance test
was run. No Phase 1/2 work was started.

Changes in this continuation: added a browser-fake-filesystem integrity test
in `app/src/store/phase0-integrity.test.ts`, including two `it.fails` cases
for known defects. These cases are expected to fail their assertions:
Vitest reports them as passing only because failure is explicitly expected.
No application implementation, document format, native smoke script, live
process or real document was modified.

Commands run from `app/`:

| Command | Result |
| --- | --- |
| `npx vitest run src/store/phase0-integrity.test.ts` (initial) | 2 pass, 1 ordinary failure: pending edit overwritten |
| `npx vitest run src/store/phase0-integrity.test.ts` (second) | 3 reported pass including one expected failure; 1 ordinary failure: future version accepted |
| `npm run test` (after marking both known defects `it.fails`) | 9 files, 85 reported passed; **2 are expected failures, not working features** |
| `npm run test:e2e` | Chromium 15 passed; synthetic pinch, fake filesystem |
| `npx tsc --noEmit` | PASS |
| `git diff --check` (repository root) | PASS for tracked-file diff |
| `sysctl -n machdep.cpu.brand_string hw.memsize hw.ncpu`; `sw_vers` | Apple M1, 16 GiB RAM, 8 logical CPUs; macOS 15.7.9 build 24G830 |

### Acceptance matrix

Statuses are for the indicated scope, not extrapolated to native:

| Criterion | Status | Evidence / limitation |
| --- | --- | --- |
| Identity, store, single instance, file association and old script audit | PASS | Code-path audit in isolation design; no runtime identity proof |
| Isolation design and threat assumptions | PASS | Design documented; independent review/approval pending |
| Native harness and fail-closed OS enforcement | NOT RUN | No approved or proven sandbox; no implementation |
| Production invariance before/after native run | NOT RUN | Native execution deliberately not performed |
| Open/close without editing | PASS (fake filesystem) | New unit test compares original string; native bytes NOT RUN |
| Save and reopen | PASS (fake filesystem) | Existing store and browser tests; native NOT RUN |
| Same-file split edits, sequential | PASS (Chromium) | Existing `split-sync.spec.ts`; concurrent cases below |
| Same-file split, pending stale edits | FAIL | Reproduced store defect D1 below |
| Independent undo/redo across documents | NOT RUN | No complete targeted cross-document undo and redo evidence |
| External modification | PASS (fake filesystem) | Existing cancellation/overwrite tests; native race NOT RUN |
| Crash recovery | PASS (simulated fake filesystem) | Existing draft-load test; real process crash NOT RUN |
| Malformed file | PASS (fake filesystem) | New unit test checks error and unchanged input |
| Unsupported future version | FAIL | Reproduced store defect D2 below |
| Mind map P0 audit | NOT RUN | Existing lifecycle tests pass; full shortcut and native audit incomplete |
| Native startup/latency/FPS/memory performance | NOT RUN | Hardware recorded; fixtures and repeatable measurement harness absent |
| Mixed-engine performance | NOT RUN | No second engine; outside Phase 0 implementation scope |
| Final human review of evidence | NOT RUN | Required before closing Phase 0 |

### Reproduced defects

- **D1 — pending split-view edit is lost (FAIL).** In the fake filesystem,
  load one document; submit view A's x=111 snapshot and view B's y=222
  snapshot from the same base before flushing; flush. The resulting x is 10,
  not 111. `scheduleCommit` replaces the single pending snapshot for the
  document. This proves the store-level interleaving loses an update; the
  frequency and exact user-facing trigger in native UI remain unverified.
- **D2 — unsupported future version accepted (FAIL).** Seed a syntactically
  valid Excalidraw-shaped document with version 99999. `openPath` returns no
  error. `loadScene` checks type and elements but not version. The test did
  not save it and does not claim an actual file was overwritten. A compatible
  version policy requires review before changing reader behavior.

### Mind map audit notes

Existing Chromium lifecycle, reparent and connector tests passed. Static
inspection of `EditorPane.tsx` shows the custom key handler explicitly handles
Tab, Enter, Delete and Backspace; it does not distinguish Shift+Enter and does
not itself handle F2, arrow navigation or Space collapse. Excalidraw may handle
some keys separately; these are **unverified gaps**, not reproduced defects.

### Performance baseline

Hardware and OS are recorded above, but there are **no valid startup, FPS,
latency or memory measurements yet**. The test-suite elapsed times are not
application performance baselines. Next: define synthetic fixture contents,
warmup/sample counts and measurement instrumentation, then run only after
native isolation is proven. Do not invent targets or present placeholder
numbers as results.

Working tree based on `origin/main` merge `fdd54c6`; planning documents and an
existing local modification to `app/scripts/native-smoke.sh` were uncommitted.
No application source code was changed as part of this baseline.

Commands run from `app/`:

| Command | Result |
| --- | --- |
| `npm run test` | 8 files, 81 tests passed |
| `npm run test:e2e` | Chromium: 15 tests passed |
| `cargo test --manifest-path src-tauri/Cargo.toml --lib` | 5 tests passed |

These results cover the existing tests only. Browser tests use a fake
filesystem; the pinch test uses synthetic gesture events. Rust unit tests
exercise file functions, not a running native UI. They do not establish
byte-preserving no-edit behavior, concurrent split safety, crash recovery, or
physical trackpad behavior in WKWebView.

No native smoke script was run and no live Loupe instance was closed. Native
data isolation, app bundle behavior and performance baselines remain pending.
Browser test logs show warnings about `NO_COLOR` and `FORCE_COLOR`; no test
failure resulted.

## Isolation investigation (not yet a verified harness)

- The current bundle identifier is `com.zeihanaulia.loupe`; the store plugin
  loads `loupe.json`. The existing smoke script points directly at the
  production Application Support path, uses a fixed `/tmp/loupe-smoke`, can
  remove files and terminate all processes named `loupe`, and modifies a
  launchd-wide environment variable.
- A safe harness must use a separately built test identifier and isolated
  app-data and uniquely created fixture roots, avoid global launchd changes,
  target only its own process, and refuse to run if isolation cannot be
  proven. Confirm Tauri store and single-instance identity behavior in the
  actual test build; a different identifier alone is not proof of isolation.
- No harness has yet been implemented or tested, and no production store or
  process invariance has yet been measured.
