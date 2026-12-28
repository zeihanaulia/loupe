---
name: Excalidraw Format
description: The .excalidraw (JSON) file structure for the Loupe viewer — parsing, validation, element types, appState, version compatibility, and safe file-opening rules. Use when reading, writing, validating, or displaying .excalidraw files.
---

# Excalidraw Format

Loupe reads `.excalidraw` files = a JSON scene. Full details are in `references/format.md` (read it when implementing), summary below.

## Workflow

1. Read `references/format.md` for the full schema when writing a parser/validator.
2. Mandatory rules for the viewer:
   - **Parse as JSON first**, never assume structure — files can be corrupt or from older versions.
   - Minimum validation: `type === "excalidraw"`, `elements` is an array, every element has a known `id` + `type`. On failure → show a designed error state (DESIGN-SYSTEM §6), never crash or a blank screen.
   - **`version`**: scenes use `version: 2`. Be tolerant of elements missing newer fields (fill defaults); never reject a file just because of unknown fields.
   - **Never execute** file contents (element `link`, image `src`, embeds) without sanitization — files come from outside the app.
   - `appState` only holds display preferences (e.g. `viewBackgroundColor`, `theme`); never trust it as data — the `elements` array is the content.
3. Compatibility: the same file must still open on excalidraw.com — when re-saving (if that feature exists later), do not strip fields you do not understand.
4. The draw.io format (`.drawio`, XML) is a separate scope — never mix the parsers.
