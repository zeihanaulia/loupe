---
name: HIG Lookup
description: Fetch official Apple Human Interface Guidelines specs (color, typography, layout, materials, macOS component guidance) directly from developer.apple.com — use when DESIGN-SYSTEM.md does not cover a specific question, or when a current HIG value/rule is needed and must not be invented.
---

# HIG Lookup

## Workflow

1. Determine the HIG topic needed. URL pattern:
   `https://developer.apple.com/design/human-interface-guidelines/<topic>`
   Common topics: `color`, `typography`, `layout`, `materials`, `dark-mode`, `design-principles`, `foundations`, `macos` (platform guidance), `buttons`, `menus`, `text-fields`.

2. Fetch the page with `webfetch`. **Important:** HIG pages are JS-rendered — fetches sometimes return only the title. If the content is empty/too short:
   - Fall back to `websearch` with the query: `site:developer.apple.com/design/human-interface-guidelines <topic> <keywords>` — search snippets usually contain the guideline sentences.
   - Or find a reputable mirror (e.g., a GitHub repo quoting the HIG) as a supplement, but **prefer Apple's own source**.

3. Compare the result with `DESIGN-SYSTEM.md` (relative: `../../DESIGN-SYSTEM.md`):
   - Already covered → cite the relevant section of the document.
   - Not covered / different → propose an addition/update to the document (never quietly use a different value in code).

4. Always include the source URL when reporting. For colors: remind that HIG hex values are **references** — production uses system APIs (`NSColor.systemBlue`, `Color(.systemBlue)`, etc.).
