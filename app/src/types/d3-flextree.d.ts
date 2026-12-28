/** Minimal typings for d3-flextree (the package ships no types). */
declare module "d3-flextree" {
  import type { HierarchyNode } from "d3-hierarchy";

  export interface FlexNode {
    x: number;
    y: number;
    data: unknown;
  }

  export function flextree<T>(options: {
    nodeSize: (node: HierarchyNode<T>) => [number, number];
    spacing?: number;
  }): (root: HierarchyNode<T>) => void;
}
