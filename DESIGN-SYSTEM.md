# Design System — Loupe (based on the Apple Human Interface Guidelines)

> **Loupe** is a macOS-first visual thinking workspace. Its current editor is
> Excalidraw; additional architecture and process engines are planned, not
> yet implemented.
> Primary source: [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/getting-started)
> Target: **desktop app (macOS-first)** — platform-neutral tokens (spacing, radius, type hierarchy) are reusable for web/electron; rules marked **(macOS)** apply to the native shell only.
>
> **Last reviewed against the HIG: December 28, 2026.** The HIG changes regularly (Color: June & December 2025 updates; Materials: June & September 2025) — re-review when the HIG updates.

This document is the **single source of truth** for visual and interaction decisions in this project. All UI work (code and design alike) must follow it.

---

## 1. Principles

Taken from the HIG ([Design principles](https://developer.apple.com/design/human-interface-guidelines/design-principles) and [Getting started](https://developer.apple.com/design/human-interface-guidelines/getting-started)):

| Principle | Meaning in this project |
| --- | --- |
| **Clarity** | Text and icons are clearly legible; never sacrifice legibility for aesthetics. |
| **Deference** | The UI highlights content, not itself. Minimal chrome. |
| **Depth** | A clear visual hierarchy — layers, materials, and transitions create a sense of space. |
| **Consistency** | Once a behavior/appearance is established, use it throughout the app. |
| **Feedback** | Every action has a clear, immediate response. |
| **Hierarchy, Harmony, Consistency** — Liquid Glass era design direction | Controls and navigation are separated from content; shapes follow the hardware. References: [Materials](https://developer.apple.com/design/human-interface-guidelines/materials) & [Adopting Liquid Glass](https://developer.apple.com/documentation/TechnologyOverviews/adopting-liquid-glass). |

Practical rules:

- **One decision, one place.** When in doubt, check this document first — never define a new token without adding it here.
- **Follow the system first, customize second.** Platform features (toolbar, sidebar, menu bar, shortcuts) are used as-is before inventing new patterns.
- **Deviations from the HIG must be documented** in this document with their rationale.

---

## 2. Color

### 2.1 Rules

- **Never hard-code raw color values in code.** Always go through tokens (§2.2) that point at **system color APIs** (HIG: *"Avoid hard-coding system color values in your app… values may fluctuate from release to release"*). The hex values below are **design references only**.
- Every custom color **must** have light + dark variants **and an increased-contrast variant for both** — even when the app ships in a single appearance, provide light + dark for Liquid Glass adaptivity (HIG Color — Best practices).
- One color = one meaning. Never use the same color for different meanings.
- Never rely on color alone to convey information — always pair it with text/icons (*Differentiate Without Color*).

### 2.2 Semantic color tokens

**Mechanism:** the "API" column is what code uses; the hex column is a design reference only (some label/separator hex values are not official HIG publications — community estimates).

> **Per-stack implementation:** the Loupe shell is **Tauri (web frontend)**, so the tokens above are exported as **CSS custom properties** (`--label-primary`, `--bg-primary`, `--accent`, …) honoring `prefers-color-scheme` (light/dark) and `prefers-contrast` (increased contrast). The API column is used for (a) the Swift Quick Look extension, and (b) guaranteeing that a token means the same thing as the system API. CSS values equal the reference hex in these tables, but they come from **one source** — never hard-code separate hex values in components.

**Text (labels)** — **(macOS)** AppKit APIs, hex = iOS-style reference:

| Token | API (macOS) | Light / dark reference | Usage |
| --- | --- | --- | --- |
| `label.primary` | `NSColor.labelColor` | `#000000` / `#FFFFFF` | Titles, primary content |
| `label.secondary` | `NSColor.secondaryLabelColor` | `#3C3C43`@60% / `#EBEBF5`@60% | Metadata, subtitles |
| `label.tertiary` | `NSColor.tertiaryLabelColor` | `#3C3C43`@30% / `#EBEBF5`@30% | Captions, active placeholders |
| `label.quaternary` | `NSColor.quaternaryLabelColor` | `#3C3C43`@18% / `#EBEBF5`@16% | Faintest content |
| `label.link` | `NSColor.linkColor` | — | Links (follows the system accent) |

**Background** — **(macOS)**:

| Token | API (macOS) | Light / dark reference | Usage |
| --- | --- | --- | --- |
| `bg.primary` | `NSColor.windowBackgroundColor` | *(not pure white on macOS)* | Main window background |
| `bg.secondary` | `NSColor.underPageBackgroundColor` / sidebar material | — | Panels / sidebars |
| `bg.grouped` | `NSColor.controlBackgroundColor` | — | Control/card backgrounds |
| `separator` | `NSColor.separatorColor` | `#3C3C43`@29% / `#545458`@60% | Hairline separators |

**Functional** — system APIs, hex = HIG table reference per June 2025:

| Token | API (macOS) | Light / dark reference | Meaning |
| --- | --- | --- | --- |
| `accent.primary` | **`NSColor.controlAccentColor`** (follows the user's accent color!) | `#0088FF` / `#0091FF` | Primary action, selection |
| `state.success` | `NSColor.systemGreen` | `#34C759` / `#30D158` | Success |
| `state.warning` | `NSColor.systemOrange` | `#FF9500` / `#FF9230` | Warning |
| `state.error` | `NSColor.systemRed` | `#FF3B30` / `#FF4245` | Error / destructive |
| `state.info` | **Loupe custom color** → `NSColor.systemTeal` as default | `#00C3D0` / `#00D2E0` | Information *(not an HIG system color; if custom: light+dark+increased contrast are mandatory)* |
| `fill.primary` | Accent-independent fill (`NSColor.quaternaryLabelColor` etc.) | `#787880`@20% / `#787880`@36% | Non-interactive control fill |

**Accessibility:** text ≤ 17 pt needs a contrast ratio of at least **4.5:1**; text ≥ 18 pt or bold needs at least **3:1** (HIG Accessibility — Vision). Always test the increased-contrast variants.

---

## 3. Typography

### 3.1 Rules

- Font: **SF Pro** — access through system APIs (`NSFont.systemFont`, `Font.system`); **never bundle the font files yourself**. Do not add a second typeface without a strong, documented reason.
- Use the *built-in text styles* so hierarchy stays consistent. Allowed weights: **Regular, Medium, Semibold, Bold**. Avoid Ultralight/Thin/Light (hard to see at small sizes).
- Minimum text size **10 pt** (the HIG minimum for macOS); default body **13 pt**. Below 10 pt only for non-essential decorative elements.
- Hierarchy is conveyed through **size + weight + color**, never color alone.
- **(macOS)** macOS **does not support Dynamic Type** (HIG). Honor the **Text Size** and **Bold Text** settings (System Settings > Accessibility) where possible; the layout must stay readable when text size changes. When text grows, prioritize important content (tab titles do not grow with it).
- **(web build)** Honor `prefers-reduced-motion` and `prefers-contrast`.

### 3.2 Type scale — macOS built-in text styles

Source: [HIG Typography — Specifications](https://developer.apple.com/design/human-interface-guidelines/typography#Specifications). Deviations must be documented here.

| Token | Size / line height | Weight (emphasized) | Usage |
| --- | --- | --- | --- |
| `type.largeTitle` | 26 / 32 | Bold | Large titles |
| `type.title1` | 22 / 26 | Bold | Section titles |
| `type.title2` | 17 / 22 | Bold | Panel titles |
| `type.title3` | 15 / 20 | Semibold | Card titles |
| `type.headline` | 13 / 16 | Bold (Heavy) | Inline emphasis |
| `type.body` | 13 / 16 | Regular (Semibold) | Primary content (default) |
| `type.callout` | 12 / 15 | Regular | Supporting text |
| `type.subheadline` | 11 / 14 | Regular | Metadata |
| `type.footnote` | 10 / 13 | Regular | Footnotes |
| `type.caption1` | 10 / 13 | Medium | Captions / timestamps |
| `type.code` | 12 / 17 | Menlo/monospace | Code, IDs, tabular numbers |

---

## 4. Layout & Spacing

- **8 pt grid** — **an internal Loupe convention, not an HIG specification** (the HIG defines no grid). Allowed sub-steps: 4, 8, 12, 16, 20, 24, 32, 40, 48. When a system component defines its own spacing (toolbar, list, alert), **follow the system spacing first**.
- **Outer window margin:** 20 pt (main content); gutter between panels: 16 pt — internal conventions that system component spacing may override.
- **Internal component spacing:** 8 pt (tight) / 12 pt (normal) / 16 pt (loose). Padding ~12 pt for bezelled elements, ~24 pt for unbezelled ones (HIG Accessibility).
- **Alignment:** align elements to shared lines; indentation = subordinate hierarchy.
- **(macOS) Control size:** default **28×28 pt**, minimum **20×20 pt** (HIG Accessibility — Mobility; the 44 pt figure is iOS, do not use it).
- **(macOS) Windows:** respect AppKit's system-defined margins; **never place critical controls/information at the bottom of a window** (the bottom edge often sits off-screen). The layout must hold up when the window is resized and when text size changes.

---

## 5. Materials, shape & elevation

### 5.1 Liquid Glass — functional layer **(macOS 26+)**

HIG Materials: the platforms feature two kinds of materials — **Liquid Glass and standard materials**.

1. **Do not use Liquid Glass in the content layer** — only for functional layers: toolbar, sidebar, tab bar, alerts, popovers. Content uses standard materials.
2. Use it **sparingly** on custom controls; system components adopt it automatically.
3. Two variants: **regular** (default) and **clear** (over media; when content is bright, add dark dimming at **35% opacity**).
4. **Use color on Glass sparingly** — reserve it for elements that truly benefit; color the *background* of a prominent button, not its symbol/text.

### 5.2 Standard materials — content layer

- Blur/vibrancy separates the foreground from content; **(macOS)** choose the `behindWindow` (content under the window) or `withinWindow` (content inside the window) blending mode.
- Controls over materials use the system **vibrant** colors; test with **Reduce Transparency** (materials become opaque).

### 5.3 Shape & elevation

| Token | Value | Usage |
| --- | --- | --- |
| `radius.small` | 5 pt | Chips, tags, small elements |
| `radius.medium` | 8 pt | Inputs, buttons |
| `radius.large` | 12 pt | Cards, modal panels |
| `radius.pill` | 999 pt | Optional primary-action buttons |
| `border.hairline` | 1 pt | Separators, control strokes |
| `shadow.medium` | `0 4 16 @ 8%` | Floating cards |

Elevation only marks layers that are genuinely on top — never stack decorative shadows.

---

## 6. Components & chrome (macOS)

### 6.1 Core components

| Component | Rules |
| --- | --- |
| **Buttons** | One primary action **per screen/context**; secondary is fainter; destructive is separate and uses `state.error`. Labels use clear verbs ("Save", not "OK" when ambiguous). |
| **Inputs** | A permanent label above (not just a placeholder). Placeholder = format/example, not a label. Errors appear below the field with text + color. |
| **Lists / Tables** | Selectable rows, clear headers, a guiding empty state. Keyboard navigation is mandatory (↑↓, Enter, Space). |
| **Navigation** | macOS: **sidebar + toolbar + menu bar**; never force mobile patterns (bottom tab bars) onto the desktop. |
| **Dialogs / Alerts** | Modals only for decisions that halt the flow. Default and cancel buttons follow the platform's standard positions. |
| **Feedback** | Loading over 200 ms is shown *(community convention, not an HIG figure)*; destructive actions have undo/confirmation; every state (loading/empty/error) has a design — never a blank screen. |

### 6.2 Windows & sidebar **(macOS)**

- The user can hide/customize the toolbar → **every command must also exist in the menu bar** (with a shortcut); design overflow for when the window shrinks.
- Sidebar: **never hidden by default** (discoverability); consider auto-hide when the window shrinks.
- Libraries view uses a permanently labeled library search, compact rows with
  previews of real bundled symbols, and right-aligned native checkboxes.
  Optional pack provenance, license, size, and checksums remain accessible
  before installation. Search filters available libraries without changing
  their activation state.
- Shape palette dragging uses pointer input rather than HTML drag-and-drop:
  Tauri's native file-drop handler intercepts HTML drops in WKWebView. A drop
  must target an editable Excalidraw pane; clicks and keyboard activation
  continue to insert a shape at the center.
- **Quick connect:** when exactly one supported shape is selected in an
  editable Excalidraw pane, directional controls appear immediately outside
  its bounds. Dragging a control to another supported shape creates a real
  editable, bound arrow in one undo step. Clicking a control opens a compact
  shape chooser; the user can create a supported new shape or explicitly
  choose an existing target. It must never auto-connect to a nearby shape.
  Controls must follow zoom, pan and
  selection, be keyboard accessible, and never appear in read-only views.
  Unsupported element geometry must not produce a misleading control. Mind
  map topics use their own add-child control instead of quick-connect handles.
- The toolbar wraps around the window controls (no permanent safe area); sidebar and tab toggles live in the **View** menu.
- Window state (active/inactive) uses system-defined appearances.

### 6.2.1 Editor shell parity (2026-12-30, diagrams.net-style)

The editor shell is canvas-first: compact top bar · left Shapes sidebar ·
central canvas · right contextual Inspector · built-in floating tool dock ·
bottom-right zoom controls · bottom status bar.

- **Top application bar** (`--toolbar-height: 44px`): icon-first compact
  buttons (30 pt hit targets) — Shapes toggle, Open, Save, Search-shapes —
  followed by an **editable document title** that performs a TRUE file rename
  (same directory, moves the file, refuses collisions with a visible error,
  keeps drafts/recents in sync — never a silent Save-As copy); right side:
  Inspector toggle and an overflow (⋯) menu holding secondary actions
  (Save As, PNG/SVG export, Split/Stack/Merge). No decorative or
  non-functional buttons: actions that exist only natively (undo/redo) stay
  in Excalidraw's footer islands because the engine exposes no history API.
- **Floating tool dock:** Excalidraw's built-in top-center dock provides
  selection/hand/shapes/connector/text/draw with active state, tooltips,
  shortcuts and cursors. Loupe does not duplicate it.
- **Zoom controls:** Loupe's own bottom-right control (− · live % · + ·
  fit). The live percentage reads the pane's real `appState.zoom`; zoom
  anchors the viewport center. Excalidraw's built-in zoom buttons are hidden
  via CSS — an approved third-party UI exception (pinned dependency,
  class-based; revisit on Excalidraw upgrades).
- **Contextual Inspector** (`--inspector-width: 260px`): compact header with
  a live selection status; page-level properties (grid toggle + grid size,
  canvas background palette) when nothing is selected; functional style
  properties (fill/stroke palette, width S/M/L, opacity steps, line style +
  arrowheads for connectors, W/H for resizable shapes) when a selection
  exists. Controls that cannot affect the current selection are not
  rendered; read-only views disable editing.
- **Page navigation:** none of the current engines support multi-page
  documents, so no page bar is rendered (explicit parity gap — see
  `docs/ui-parity.md`). Never fake unsupported capabilities.
- Opening/closing/resizing panels must not reset canvas viewport, zoom,
  selection or document state (regression-tested).

### 6.3 Menus & shortcuts **(macOS)**

- Every primary action has a menu entry and a standard macOS keyboard shortcut (⌘S, ⌘O, ⌘F, ⌘Q, ⌘W…).
- **Never override system/assistive-technology shortcuts** (⌘Tab, ⌥⌘Space, etc.) — see [macOS keyboard shortcuts](https://support.apple.com/en-us/102650).
- Menu order and naming follow macOS standards: App, File, Edit, View, Window, Help.

### 6.4 Platform integration

- **Quick Look:** register a preview extension (`QLPreviewingController`) so `.excalidraw` files can be previewed from Finder without opening the app.
- **Spotlight & Shortcuts:** support App Intents so app actions (e.g., open recent file) appear in Spotlight/Shortcuts.
- **Drag & drop** onto the dock icon and Share menu follows standard document-based app behavior.

### 6.5 Contextual menus (right-click)

- Appear at the cursor; **dismiss** on outside click, Escape, window blur, or resize — never stack.
- Items are **24 pt** tall, **12 pt** horizontal padding, `type.body` text (13 pt); shortcuts right-aligned in `label.tertiary`.
- Active-item highlight = `accent` background + `--accent-contrast` text (follows the system accent color).
- Separators: `border.hairline` in `separator` color, 4 pt vertical margins.
- Menu panel: **6 pt** radius, `shadow.medium`, `bg.primary` background.
- **Tabs:** Split Right and Split Down create a second view of the selected
  tab, then Close, Close Others, Close Editor Group and Reveal in Finder.
  Keep the menu flat; disable split actions at the editor-group limit.
- Until concurrent editing is safe, the first surviving tab for a document is
  editable; secondary views display “Read only” in their tab and follow the
  document while retaining independent navigation.
- **Canvas:** document actions (Save, Save As…, Export PNG/SVG…, Toggle Inspector), **Canvas Background: #color** (one click = next palette color, `lib/canvasPalette.ts`), **Reset Canvas Background** (back to `#ffffff`, disabled when already default), and **Appearance: …** — editing operations (copy/paste/delete) stay on Excalidraw's shortcuts; do not imitate Excalidraw's menu.

### 6.5.1 Multi-engine governance (planned)

- Loupe owns the common shell, document tabs, inspector, dialogs and
  capability-based commands. Each engine must have documented guidelines for
  toolbars, palettes, focus, keyboard interaction and error states before its
  UI is accepted.
- Preserve standard BPMN/DMN and other notation symbols. Adapt or contain
  engine-provided chrome to approved Loupe patterns; do not silently replace
  semantic notation with decorative icons.
- New components and token mappings require an update here before code.
  Review light, dark and increased-contrast modes, keyboard and VoiceOver,
  reduced motion, mixed-pane screenshots and token enforcement. Document
  approved third-party UI exceptions and limitations; do not claim conformance
  solely from a screenshot.
- Shapes live in a left sidebar, not in the document toolbar. The sidebar
  defaults open, has a close control and toolbar toggle, a permanently labeled
  search field, collapsible groups of preview buttons, and an SVG import
  action. A More shapes button opens a Libraries view within the same sidebar;
  the view is a grouped picker — a collapsible **Bundled** group and a
  collapsible **Optional** group, each carrying its availability status in the
  group header (secondary disclosure at group level), with Back and Close
  controls. Every library row is a real thumbnail strip (two symbols) plus the
  library name, caption metadata, and a pill switch on the right — a labeled
  checkbox styled with `radius.pill`. Bundled groups are enabled with these
  labeled switches. Optional rows that have no local assets yet show an honest
  empty preview frame (dashed, no fabricated thumbnails) and an explicit
  Install button instead of a switch; installed optional rows switch like
  bundled ones and gain real thumbnails. Optional rows state their
  installation status as text: "Not installed", "Installing…" or
  "Installed · Available offline".
  Locally bundled technology groups disclose source, license and total SVG size
  beneath the library name in secondary caption text.
  Optional libraries display their pinned source, download size, license and
  explicit Install button before any request. Installation status and failure
  are text; installed items are available offline. Do not present a failed or
  unverified download as installed. Multi-asset collections list their total
  size and disclose each asset's pinned checksum before installation.
  Technology-brand libraries must disclose that trademarks belong to their
  owners and do not imply endorsement. Do not invert colored logo previews.
  Choices persist locally, search only matches enabled groups, and an empty
  state explains how to enable a library. This view does not download packs.
  Its width uses `--shapes-sidebar-width` (240 pt, matching
  the inspector). The palette uses compact icon-only buttons in a responsive
  grid of up to five columns; each retains its accessible name and tooltip.
  Previews use `--shapes-preview-size` (24 pt). Use existing
  semantic background, border, text, spacing and focus tokens. In dark mode
  invert the monochrome preview only, never the SVG embedded in the document.
  Click inserts at the active canvas center; dragging a preview to an editable
  canvas centers the symbol at the drop point. Read-only views reject drops.
  Buttons insert
  into the active editable Excalidraw view and are disabled otherwise.
  The always-available General group uses the same preview grid for editable
  native rectangle, rounded rectangle, ellipse, diamond, line, arrow and text elements; search, click
  and drag use the same interaction and read-only rules as other shapes.
  Flowchart is a bundled optional group of unbranded SVG symbols; inserting
  one embeds it as an image, not as an editable semantic flowchart element.
  UML basics is also a bundled optional group of static SVG symbols, not a
  UML modeling engine; inserted images do not have editable compartments.
  Network devices is a bundled, unbranded library of static SVG images; it
  follows the same library selection, search, insertion and embedding rules.
  Empty search results are stated in text. Symbols are generic, not vendor
  branding; imported SVGs must be validated, sanitized and embedded.
- The Mermaid source editor (`.mmd`, second engine) is a single permanent
  labeled monospace textarea using `type.code` + `--font-mono`, `bg.tertiary`
  fill, `border.hairline` and `radius.medium`; it spans the pane with 12 pt
  padding. Secondary views render it read-only. PNG/SVG export, canvas
  background and SVG import are disabled for this engine because they are
  Excalidraw capabilities. A Preview button toggles an offline, read-only
  preview beneath the source, using existing semantic background, border,
  spacing and text tokens. Clearly identify its limited syntax: linear
  flowcharts with TD, TB, BT, LR or RL direction and plain node labels only. Unsupported
  input shows a text explanation instead of a partial or misleading diagram.

### 6.6 Inspector

- Utility panel on the **right**, default width **260 pt** (`--inspector-width`), toggleable (⇧⌘I) from the toolbar or the View menu.
- Contextual per §6.2.1: page properties with no selection; functional style
  controls with a selection (documented above); flat label/value rows for
  informational fields; no cards.
- `bg.secondary` background, `border.hairline` in `separator` color on the left edge.
- Three sections: **Document** (name, path, element count, save status), **Canvas background** (swatch palette), and **Selection** (count/type, position, size, stroke/fill colors).
- The Canvas background palette must include light colors (white, cream `#fffce8`, gray `#f8f9fa`, light blue `#f5faff`, mint, pink) **plus non-black darks** (`#1c1c1e`, `#26324a`) — never only black/white.
- Toggle rows (Grid) use the shared pill-switch presentation — a labeled
  checkbox styled with `radius.pill`, keeping `role="switch"` — matching the
  Libraries picker switches.
- Section labels: `type.subheadline` in `label-secondary`; values: `type.callout` in `label-primary`.
- Flat label–value row pairs; **never** wrap them in cards/rounded containers (avoid web-dashboard patterns).

### 6.7 Appearance (System / Light / Dark)

- The app ships its own appearance choice: **System** (default, follows macOS), **Light**, **Dark** — the user does **not** need to change system settings to switch modes.
- Access: the native **View ▸ Appearance** menu (with checkmarks) and the **"Appearance: …"** item in the canvas context menu (right-click) — one click cycles System → Light → Dark → System.
- The preference is stored locally (`loupe.appearance`) and applied at boot (no flash).
- **WYSIWYG canvas:** Excalidraw's dark-mode inversion filter (`--theme-filter`) is **disabled** for Loupe panes — canvas and palette colors are shown as they truly are, light on a dark shell. The shell still follows the §2 tokens.
- The Excalidraw `theme` prop always follows the effective appearance (shell and canvas stay in sync).

### 6.8 Mind map controls

- Mind maps are **content, not chrome**: topics/connectors are ordinary Excalidraw elements (topics = containers with `type.body` 13 px labels; connectors = sampled-bezier arrows). Branch colors are document content — never reuse them as UI accent colors.
- **Keyboard-first** (capture-phase, only while a topic is selected and no text field is active): **Tab** = child topic, **Enter** = sibling topic, **Delete/Backspace** = delete whole branch. Double-click edits the label inline (native bound text).
- **Context menu (right-click a topic)** groups, in order: structure (Add Child / Add Sibling / Collapse–Expand / Delete Branch), then layout (Direction cycle, Layout strategy cycle), then style (Branch Color automatic/custom, Icon…, Note…, Link…, Attachment…), then interchange (Export Outline/OPML, Import…). Menus stay flat (no submenus) with `sep` dividers per §6.5.
- **Automatic layout** is the default: after text edits or drags the map re-lays out (snap-back when a branch is dropped on empty canvas; reparent when dropped on another topic). Machine-generated relayouts never enter the undo stack; explicit structural commands are single undo steps.
- **Topic "+" button** (discoverability — right-click must not be the only way): when **exactly one topic is selected** in the active pane, a **22 pt pill button** appears at the topic's **right edge** (`radius.pill`, `border.hairline`, `shadow.medium`, `bg.primary`; hover = `accent` fill + `--accent-contrast` glyph). It is positioned in a `requestAnimationFrame` loop from the live pane transform so it tracks pan/zoom, and clicking it adds a child (same action as Tab). It sits above the canvas (z-index 5), below Excalidraw popups, and stops pointer propagation so the selection survives the click.
- **Inspector §6.6** gains a *Mind map* section (direction, layout, depth, state, branch color, icon, note, link, attachment) for the selected topic.

### 6.9 Prompt dialog

- In-app modal text input (WKWebView has no `window.prompt`; the Tauri dialog plugin has no text input) — used for icons, notes, links, branch colors, attachments.
- Panel: `bg.primary`, `border.hairline` `separator`, `radius.medium`, `shadow.medium`, centered over a `rgb(0 0 0 / 28%)` scrim.
- Label: `type.headline` semibold; input 28 pt high with `radius.medium` and a 2 px `accent` focus ring; actions right-aligned — Cancel (`tool-button`) + OK (`tool-button primary`).
- Enter submits, Escape cancels (and closes the dialog), clicking the scrim cancels; the input is focused and auto-selected on open.

---

## 7. Motion

- Standard durations: **150–250 ms** (micro), **250–400 ms** (layer transitions). Easing: `ease-out` for entering, `ease-in` for exiting. *(internal convention)*
- Animation must **serve meaning** (continuity, change), not decoration.
- **Honor Reduce Motion:** **(macOS)** `NSWorkspace.shared.accessibilityDisplayShouldReduceMotion`; **(web)** `prefers-reduced-motion`. Replace x/y/z-axis transitions with fades; avoid animating into/out of blur; reduce bounce.
- Immediate feedback (highlight, progress) **without animation** beats delayed animation.

---

## 8. Icons (SF Symbols)

- Use **SF Symbols** with weights consistent with surrounding text; symbol availability varies by OS version.
- **Variants:** **outline** in toolbars/lists, **fill** to mark selection/active state. Pick a rendering mode (monochrome/hierarchical/palette/multicolor) that reads on every background.
- Scale (small/medium/large) adjusts emphasis without breaking weight matching.
- **License:** SF Symbols may not be used in app icons/logos/trademarked use.
- Icons always pair with a label when their meaning is not universal; unlabeled symbols need accessible labels.
- Symbol animations are for feedback/status only (e.g., `pulse` while loading) and must honor Reduce Motion.
- Never mix icon styles (outline vs filled) within one context.

---

## 9. Accessibility checklist (must pass before completion)

- [ ] Text contrast **≥ 4.5:1 (≤ 17 pt)** and **≥ 3:1 (≥ 18 pt or bold)**, tested in light AND dark.
- [ ] Every interaction works **keyboard-only**; focus ring visible; compatible with **Full Keyboard Access** (all controls reachable via Tab/arrow, no keyboard traps); shortcuts never override system shortcuts.
- [ ] Every control has an accessible label; unlabeled icons get `aria-label`/`accessibilityLabel`.
- [ ] **Not color-alone** (*Differentiate Without Color*): status/error always has accompanying text or an icon.
- [ ] Real test with **VoiceOver** on: focus order, labels, and values read correctly (audit with Accessibility Inspector).
- [ ] Test with **Increase Contrast + Reduce Transparency** on (light & dark) — layout/materials stay readable.
- [ ] Test **Reduce Motion** — non-essential animation off/fades.
- [ ] Controls ≥ **20×20 pt** (default 28×28) with adequate padding.
- [ ] Layout holds when text size is increased and the window is resized to minimum.

---

## 10. References

- [HIG — Getting started](https://developer.apple.com/design/human-interface-guidelines/getting-started)
- [HIG — Design principles](https://developer.apple.com/design/human-interface-guidelines/design-principles)
- [HIG — Color](https://developer.apple.com/design/human-interface-guidelines/color)
- [HIG — Typography](https://developer.apple.com/design/human-interface-guidelines/typography)
- [HIG — Layout](https://developer.apple.com/design/human-interface-guidelines/layout)
- [HIG — Materials](https://developer.apple.com/design/human-interface-guidelines/materials) · [Adopting Liquid Glass](https://developer.apple.com/documentation/TechnologyOverviews/adopting-liquid-glass)
- [HIG — Dark mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode)
- [HIG — Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility) · [VoiceOver](https://developer.apple.com/design/human-interface-guidelines/voiceover) · [Motion](https://developer.apple.com/design/human-interface-guidelines/motion)
- [HIG — Toolbars](https://developer.apple.com/design/human-interface-guidelines/toolbars) · [Sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars) · [Windows](https://developer.apple.com/design/human-interface-guidelines/windows) · [Menus](https://developer.apple.com/design/human-interface-guidelines/menus)
- [HIG — SF Symbols](https://developer.apple.com/design/human-interface-guidelines/sf-symbols)
- [macOS keyboard shortcuts (Apple)](https://support.apple.com/en-us/102650)
- WWDC25: [208 — Elevate the design of your iPad app](https://developer.apple.com/videos/play/wwdc2025/208/) · [260 — App Intents for Spotlight & Shortcuts](https://developer.apple.com/videos/play/wwdc2025/260/)

> **Note:** hex values are references (label/separator/fill values are not official HIG publications; system colors fluctuate between releases). In production, always use the system color APIs (`NSColor.systemBlue`, `Color(.systemBlue)`, `controlAccentColor`, etc.) or abstract tokens that resolve to them.
