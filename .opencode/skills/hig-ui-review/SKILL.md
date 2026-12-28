---
name: HIG UI Review
description: Review gate for Loupe UI before declaring a screen/feature done — checks contrast, keyboard navigation, dark mode, token usage, component consistency, and the DESIGN-SYSTEM.md §9 accessibility checklist. Use after finishing any UI work or when the user asks for a UI review.
---

# HIG UI Review

An adversarial review of UI changes. Read `DESIGN-SYSTEM.md` (relative: `../../DESIGN-SYSTEM.md`) as the benchmark, then evaluate the changes against the criteria below.

## Checklist

### 1. Tokens (DESIGN-SYSTEM §2–§5)
- [ ] No raw colors/font sizes/radii in code — everything goes through tokens.
- [ ] No new token that is not recorded in `DESIGN-SYSTEM.md`.
- [ ] Every custom color has both light **and** dark variants.

### 2. Typography (§3)
- [ ] Uses the `type.*` scale; no new typeface; no Light/Thin weights.
- [ ] Text is at least 10 pt.

### 3. Layout (§4)
- [ ] Spacing multiples of 4/8 pt (8 preferred); margins/gutters per spec.
- [ ] Holds up when the window is resized and when text size increases.

### 4. Interaction & components (§6)
- [ ] One primary action per context; destructive actions separated and using `state.error`.
- [ ] Everything is keyboard-only reachable; focus ring visible.
- [ ] Loading/empty/error states are designed (never a blank screen).
- [ ] Feedback under 200 ms for direct actions; motion honors `prefers-reduced-motion`.

### 5. Accessibility (§9) — mandatory
- [ ] Text contrast ≥ 4.5:1 (normal) / ≥ 3:1 (large & icons).
- [ ] Status is never conveyed by color alone — always paired with text/icon.
- [ ] Unlabeled controls have accessible labels (`aria-label`/`accessibilityLabel`).

## Output format

Report findings as a list:
- **BLOCKER** — violates §9 accessibility or hard-codes a token → must be fixed before done.
- **MAJOR** — inconsistent with the design document.
- **MINOR** — alignment suggestions.

Close with a verdict: `PASS` / `REVISI` (list of what must be fixed).
