# Phase 0 native test safety

Status: **Not implemented or verified.** The user has ruled out virtual
machines, custom OS sandboxes and additional testing infrastructure for this
phase. Do not modify production entitlements or execute the existing
`app/scripts/native-smoke.sh`.

## Existing behavior

The production bundle ID is `com.zeihanaulia.loupe`; the store plugin loads
`loupe.json` and drafts use `BaseDirectory.AppData`. The single-instance
plugin and macOS file associations route open events to the app. Native Rust
commands accept arbitrary file paths; a separate bundle identifier or fixture
directory does not prevent access to user files.

The existing smoke script addresses the production store, uses a fixed test
directory, changes global launchd environment and may kill Loupe by process
name. It is unsafe; preserve local modifications and do not run it.

## Proportionate test approach

- Prefer browser fake-filesystem and Rust unit tests using uniquely created,
  synthetic fixtures; do not read, create or overwrite real documents.
- Any future native automation must use dedicated test storage and fixture
  roots, scoped filesystem access, non-destructive operations and
  process-specific lifecycle management. It must not change global
  environment settings, touch the production store, register production file
  associations or terminate an unrelated process.
- Verify actual runtime identity, resolved store and fixture paths, and
  single-instance routing rather than assuming isolation from configuration.
  Fail closed when safety cannot be demonstrated.
- Before/after checks must distinguish unrelated user activity; do not expose
  production file contents. No claim of production invariance without
  independent evidence.
- Native scenarios not safely automatable remain **manual / NOT RUN**.
  Application-level regression and unrelated development need not wait on
  optional native automation, but Phase 0 completion still requires the
  agreed evidence and review.

## Limitations

No dedicated native fixture/storage procedure has been implemented or proven.
No native before/after invariance check has been run. The browser and Rust
test results must not be presented as native UI or physical trackpad results.
