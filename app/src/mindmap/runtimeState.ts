/**
 * Shared runtime state for the mind map layer (layout signatures and the
 * last applied positions) so structural commands and the auto-layout tick
 * agree on what "changed" means.
 */
import type { MapLayout } from "./layout";

export interface Pos {
  x: number;
  y: number;
}

export const runtime = {
  /** Signature of topic sizes + texts at the last layout. */
  signature: null as string | null,
  /** Absolute positions of every topic after the last layout. */
  positions: new Map<string, Pos>(),
  /** Pending auto-layout timer. */
  timer: null as ReturnType<typeof setTimeout> | null,
  /** Coalescing timer for move/drop resolution. */
  moveTimer: null as ReturnType<typeof setTimeout> | null,
};

export function rememberLayout(layouts: Array<{ layout: MapLayout; origin: Pos }>): void {
  runtime.positions.clear();
  for (const { layout, origin } of layouts) {
    for (const t of layout.topics) {
      runtime.positions.set(t.topicId, {
        x: origin.x + t.x,
        y: origin.y + t.y,
      });
    }
  }
}

export function resetRuntime(): void {
  runtime.signature = null;
  runtime.positions.clear();
  if (runtime.timer) clearTimeout(runtime.timer);
  if (runtime.moveTimer) clearTimeout(runtime.moveTimer);
  runtime.timer = null;
  runtime.moveTimer = null;
}
