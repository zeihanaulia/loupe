import { describe, expect, it } from "vitest";
import { parseLinearFlowchart } from "./mermaidPreview";

describe("limited Mermaid flowchart preview", () => {
  it("parses a directed linear chain and resolves repeated node labels", () => {
    expect(parseLinearFlowchart("graph TD\n A[Client] --> B[Gateway]\n B --> C[API]\n")).toEqual({
      direction: "TD", nodes: ["Client", "Gateway", "API"],
    });
  });

  it("parses inline chains, TB direction, and a single standalone node", () => {
    expect(parseLinearFlowchart("flowchart TB\n A[Start] --> B --> C[Finish]")).toEqual({
      direction: "TD", nodes: ["Start", "B", "Finish"],
    });
    expect(parseLinearFlowchart("graph LR\n A[Only]")).toEqual({ direction: "LR", nodes: ["Only"] });
    expect(parseLinearFlowchart("graph LR\n A --> B --> C\n C --> D")).toEqual({
      direction: "LR", nodes: ["A", "B", "C", "D"],
    });
  });

  it("preserves right-to-left and bottom-to-top directions", () => {
    expect(parseLinearFlowchart("flowchart RL\n A --> B")).toEqual({ direction: "RL", nodes: ["A", "B"] });
    expect(parseLinearFlowchart("graph BT\n A --> B")).toEqual({ direction: "BT", nodes: ["A", "B"] });
  });

  it("rejects unsupported diagrams, branching, cycles, conflicting labels and unsafe markup", () => {
    for (const text of [
      "sequenceDiagram\n A->>B: Hello",
      "graph LR\n A --> B\n A --> C",
      "graph TD\n A --> B\n B --> A",
      "graph TD\n A --> B --> C\n A --> D",
      "graph TD\n A --> B --> A",
      "graph TD\n A\n B",
      "graph TD\n" + Array.from({ length: 31 }, (_, i) => `N${i}`).join(" --> "),
      "graph TD\n A[One] --> B\n B[Two] --> A[Other]",
      'graph TD\n A[<img src=x>] --> B',
      'graph TD\n click A "https://example.com"',
      `graph TD\n A[${"x".repeat(65)}] --> B`,
      "graph TD\n" + " ".repeat(9000),
    ]) expect(() => parseLinearFlowchart(text)).toThrow();
  });
});
