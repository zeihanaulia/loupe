/**
 * Automatic branch coloring. Branch colors are CONTENT (like element
 * colors), not UI chrome — they live inside the document, not in
 * DESIGN-SYSTEM tokens.
 */

export interface BranchStyle {
  stroke: string;
  fill: string;
}

/** Root topic style. */
export const ROOT_STYLE: BranchStyle = { stroke: "#1e1e1e", fill: "#f1f3f5" };

/** Palette assigned to root branches in order (wraps). */
export const BRANCH_PALETTE: BranchStyle[] = [
  { stroke: "#4c6ef5", fill: "#edf2ff" }, // blue
  { stroke: "#2f9e44", fill: "#ebfbee" }, // green
  { stroke: "#e8590c", fill: "#fff4e6" }, // orange
  { stroke: "#9c36b5", fill: "#f8f0fc" }, // purple
  { stroke: "#0c8599", fill: "#e3fafc" }, // cyan
  { stroke: "#e64980", fill: "#ffe3ec" }, // pink
  { stroke: "#5c940d", fill: "#f4fce3" }, // lime
  { stroke: "#6741d9", fill: "#f3f0ff" }, // indigo
];

export function autoStyle(rootChildIndex: number): BranchStyle {
  return BRANCH_PALETTE[
    ((rootChildIndex % BRANCH_PALETTE.length) + BRANCH_PALETTE.length) %
      BRANCH_PALETTE.length
  ];
}

function clamp255(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

/** Lighten a #rrggbb color toward white (amount 0..1) for a fill pair. */
export function lighten(hex: string, amount = 0.86): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 0xff;
  const g = (n >> 8) & 0xff;
  const b = n & 0xff;
  const f = (c: number) => clamp255(c + (255 - c) * amount);
  return `#${((f(r) << 16) | (f(g) << 8) | f(b)).toString(16).padStart(6, "0")}`;
}

export function styleForCustomStroke(stroke: string): BranchStyle {
  return { stroke, fill: lighten(stroke) };
}

/** Does this hex look like a palette stroke? (used to decide auto vs manual) */
export function isAutoStyle(style: BranchStyle | undefined): boolean {
  if (!style) return true;
  return BRANCH_PALETTE.some(
    (p) => p.stroke === style.stroke && p.fill === style.fill,
  );
}
