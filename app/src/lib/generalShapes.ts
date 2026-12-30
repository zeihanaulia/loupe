export const generalShapes = [
  { id: "general-rectangle", name: "Rectangle", type: "rectangle", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect x="4" y="8" width="32" height="24" fill="none" stroke="black" stroke-width="2"/></svg>' },
  { id: "general-rounded-rectangle", name: "Rounded rectangle", type: "rounded-rectangle", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect x="4" y="8" width="32" height="24" rx="6" fill="none" stroke="black" stroke-width="2"/></svg>' },
  { id: "general-ellipse", name: "Ellipse", type: "ellipse", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><ellipse cx="20" cy="20" rx="16" ry="12" fill="none" stroke="black" stroke-width="2"/></svg>' },
  { id: "general-diamond", name: "Diamond", type: "diamond", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path d="M20 4 36 20 20 36 4 20Z" fill="none" stroke="black" stroke-width="2"/></svg>' },
  { id: "general-line", name: "Line", type: "line", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path d="M4 20H36" fill="none" stroke="black" stroke-width="2"/></svg>' },
  { id: "general-arrow", name: "Arrow", type: "arrow", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path d="M4 20H36M27 12L36 20 27 28" fill="none" stroke="black" stroke-width="2"/></svg>' },
  { id: "general-text", name: "Text", type: "text", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path d="M6 9H34M20 9V31M14 31H26" fill="none" stroke="black" stroke-width="3" stroke-linecap="round"/></svg>' },
] as const;

export type GeneralShapeType = (typeof generalShapes)[number]["type"];
