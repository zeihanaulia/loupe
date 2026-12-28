# The `.excalidraw` file format

Reference structure of an Excalidraw scene JSON (format `version: 2`). For the official up-to-date spec: https://docs.excalidraw.com/docs/@excalidraw/excalidraw

## Root structure

```json
{
  "type": "excalidraw",
  "version": 2,
  "source": "https://excalidraw.com",
  "elements": [],
  "appState": {},
  "files": {}
}
```

| Field | Type | Notes |
| --- | --- | --- |
| `type` | string | Always `"excalidraw"` — first validation gate |
| `version` | number | Scene format: `2` |
| `source` | string | Origin (URL), do not trust |
| `elements` | Element[] | Scene content (see below) |
| `appState` | object | Display preferences |
| `files` | object | Map `fileId →` embedded image data (base64 dataURL) for `image` elements |

## Element — shared fields

```json
{
  "id": "abc123",
  "type": "rectangle",
  "x": 100, "y": 100,
  "width": 200, "height": 120,
  "angle": 0,
  "strokeColor": "#1e1e1e",
  "backgroundColor": "#a5d8ff",
  "fillStyle": "solid",
  "strokeWidth": 2,
  "strokeStyle": "solid",
  "roughness": 1,
  "opacity": 100,
  "groupIds": [],
  "frameId": null,
  "roundness": null,
  "seed": 1,
  "version": 1,
  "versionNonce": 1,
  "isDeleted": false,
  "boundElements": null,
  "updated": 1,
  "link": null,
  "locked": false
}
```

**Viewer notes:**
- `isDeleted: true` → do not render (but do not strip it when re-saving).
- `boundElements` links text to its container (`{ id, type: "text" | "arrow" }`).
- `groupIds` for group selection; `frameId` for elements inside a frame.

## Element types

| `type` | Special |
| --- | --- |
| `rectangle`, `ellipse`, `diamond` | Basic shapes |
| `arrow` | `points: [[dx,dy], ...]`, `startBinding`/`endBinding`, `startArrowhead`/`endArrowhead` |
| `line` | `points`, no arrow bindings |
| `freedraw` | `points` (raw stroke), `pressures?` |
| `text` | `text`, `fontSize`, `fontFamily` (1 Virgil/Excalifont, 2 Helvetica, 3 Cascadia/mono), `textAlign`, `verticalAlign`, `containerId` (null when standalone), `originalText`, `lineHeight` |
| `image` | `fileId` → references `files[fileId]` (`{ id, mimeType, dataURL, created }`) |
| `frame` | Frame container, `name` label |
| `embeddable` | `link` embed |
| `magicframe` | AI-specific frame (render as a normal frame in the viewer) |
| `laser` | Ephemeral — **skip when rendering** |

## `appState` fields relevant to a viewer

```json
{
  "viewBackgroundColor": "#ffffff",
  "gridSize": null,
  "theme": "light",
  "name": "Scene title"
}
```

- `viewBackgroundColor` → the canvas background (may be honored, but it must not override Loupe's UI `bg.*` tokens).
- `theme` → last preference; Loupe's shell follows the system, while the scene may be rendered per the file's `theme`.
- Other appState fields (zoom, selection, cursor) are **per-device local state** — never apply them when opening a file.

## Viewer security rules

1. Parse with `JSON.parse` in a try/catch → failure = a designed error state.
2. Never instantiate elements by `type` without a known-type whitelist (ignore unknown types, never crash).
3. Do not auto-click/auto-fetch `link` or `source` — show them as text or require confirmation.
4. `files.*.dataURL` must only be `data:image/...` — reject any other `data:`/`javascript:` payloads.
5. Large files (> ~50 MB) → warn before a full parse.

## Compatibility

- `.excalidraw` files must round-trip to excalidraw.com — when saving, **preserve fields you do not understand** (do not strip).
- Older versions (v1) still exist; be tolerant: if `version` is unknown, try parsing `elements` as-is and show a non-blocking warning.
