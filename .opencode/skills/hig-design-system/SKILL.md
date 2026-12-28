---
name: HIG Design System
description: Load and apply the Loupe design system (based on Apple HIG) — use EVERY TIME you touch UI: styling, components, layout, color, typography, interaction. Also use when the user mentions "design system", "DESIGN-SYSTEM.md", "HIG", "Apple style", or when adding new tokens/patterns.
---

# HIG Design System (Loupe)

## Workflow

1. Read `DESIGN-SYSTEM.md` at the project root (relative to this skill's directory: `../../DESIGN-SYSTEM.md`). That document is the **single source of truth** — never invent values outside it.
2. When writing UI, apply:
   - **Color** (§2): only through tokens (`label.*`, `bg.*`, `accent.*`, `state.*`, `fill.*`). Raw hex in code is forbidden — hex in the document is a design reference only.
   - **Typography** (§3): the `type.*` scale, weights Regular/Medium/Semibold/Bold only, minimum 10 pt.
   - **Layout** (§4): 8 pt grid, 20 pt outer margin, 16 pt gutter, spacing 8/12/16.
   - **Shape & material** (§5): `radius.*`, `border.hairline`, `shadow.medium` tokens.
   - **Components** (§6): follow the per-component rules (one primary action per context, permanent input labels, sidebar+toolbar navigation on macOS, etc.).
   - **Motion** (§7): 150–250 ms micro, honor `prefers-reduced-motion`.
   - **Accessibility** (§9): the checklist must pass before declaring done.
3. If a need is **not covered** by the document (new component, new token):
   - Do not silently decide — add it to `DESIGN-SYSTEM.md` as a token/rule **first**, then implement it.
   - If an official HIG spec is needed, use the `hig-lookup` skill.
4. For `.excalidraw` file structure/parsing, use the `excalidraw-format` skill.

## Non-negotiable principles

Clarity · Deference · Depth · Consistency · Feedback. Loupe's UI is a **viewer** — minimal chrome, the content (the user's diagram) takes center stage.
