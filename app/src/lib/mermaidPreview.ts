/** Deliberately narrow, bounded Mermaid subset. Never interpret source as HTML. */
export function parseLinearFlowchart(source: string): { direction: "TD" | "BT" | "LR" | "RL"; nodes: string[] } {
  if (source.length > 8192) throw new Error("Preview source exceeds the limit.");
  const lines = source.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const header = /^(?:graph|flowchart)\s+(TD|TB|BT|LR|RL)$/.exec(lines[0] ?? "");
  if (!header || lines.length < 2 || lines.length > 30) throw new Error("Unsupported preview syntax.");
  const node = /^([A-Za-z][A-Za-z0-9_]{0,31})(?:\[([^\][<>\r\n]{1,64})\])?$/;
  const labels = new Map<string, string>();
  const ids: string[] = [];
  for (const line of lines.slice(1)) {
    const parts = line.split("-->").map((part) => part.trim());
    if (parts.length === 1 && lines.length !== 2) throw new Error("Unsupported preview syntax.");
    for (const [index, part] of parts.entries()) {
      const match = node.exec(part);
      if (!match) throw new Error("Unsupported preview syntax.");
      const [, id, label] = match;
      if (index === 0 && ids.length) {
        if (ids[ids.length - 1] !== id) throw new Error("Only a single linear flowchart can be previewed.");
      } else {
        if (ids.includes(id) || ids.length >= 30) throw new Error("Only a bounded linear flowchart can be previewed.");
        ids.push(id);
      }
      if (label !== undefined) {
        if (!label.trim() || (labels.has(id) && labels.get(id) !== label)) throw new Error("Conflicting node labels.");
        labels.set(id, label);
      }
    }
  }
  const direction = header[1] === "TB" ? "TD" : header[1] as "TD" | "BT" | "LR" | "RL";
  return { direction, nodes: ids.map((id) => labels.get(id) ?? id) };
}
