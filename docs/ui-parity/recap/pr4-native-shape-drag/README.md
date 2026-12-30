# Task: shape drag that works in the native WebView (PR #4)

Tauri's native file-drop handler consumes HTML5 drag events inside WKWebView,
so the original HTML drag-and-drop silently did nothing on macOS. The palette
now uses **pointer events with pointer capture**; clicks and keyboard
activation still insert a shape at the center, and drops outside an editable
pane are ignored.

| Screenshot | Shows |
| --- | --- |
| `03-shapes-search.png` | The palette the drag originates from (search state) |

Evidence beyond the screenshot: `shapes-sidebar.spec.ts` includes
`drags a shape even when native WebView consumes HTML drop events`, which
blocks HTML `drop` delivery and asserts the shape still lands at the drop
point — plus read-only split protection and drag/click insert coverage.
