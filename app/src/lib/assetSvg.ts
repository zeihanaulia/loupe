import DOMPurify from "dompurify";

const MAX_SVG_LENGTH = 1_000_000;
const SVG_NS = "http://www.w3.org/2000/svg";
const FORBIDDEN_ELEMENTS = new Set([
  "script", "foreignobject", "image", "iframe", "object", "embed", "audio",
  "video", "style", "animate", "animatemotion", "animatetransform", "set",
]);

/**
 * Validate an SVG before sanitizing it. Reject external references and active
 * content rather than silently turning an unsafe import into a different icon.
 */
export function sanitizeAssetSvg(source: string): string {
  if (source.length > MAX_SVG_LENGTH || /<!\s*(?:DOCTYPE|ENTITY)/i.test(source)) {
    throw new Error("SVG is too large or contains a document declaration.");
  }
  const parsed = new DOMParser().parseFromString(source, "image/svg+xml");
  const root = parsed.documentElement;
  if (root.localName !== "svg" || root.namespaceURI !== SVG_NS || parsed.querySelector("parsererror")) {
    throw new Error("Invalid SVG.");
  }
  for (const element of [root, ...Array.from(root.querySelectorAll("*"))]) {
    if (element.namespaceURI !== SVG_NS || FORBIDDEN_ELEMENTS.has(element.localName.toLowerCase())) {
      throw new Error("SVG contains unsupported content.");
    }
    for (const attr of Array.from(element.attributes)) {
      const name = attr.localName.toLowerCase();
      const value = attr.value.trim();
      if (name.startsWith("on") || name === "style" || value.includes("\\")) {
        throw new Error("SVG contains an unsafe attribute.");
      }
      if (name === "href" && !/^#[A-Za-z_][\w.-]*$/.test(value)) {
        throw new Error("SVG contains an external reference.");
      }
      if (/url\s*\(/i.test(value) && !/^url\(#[A-Za-z_][\w.-]*\)$/.test(value)) {
        throw new Error("SVG contains an external resource.");
      }
    }
  }
  // Sanitize the DOM-validated serialization, not the raw input, so both
  // passes see identical markup (no parser-differential surface).
  const serialized = new XMLSerializer().serializeToString(root);
  const clean = DOMPurify.sanitize(serialized, {
    USE_PROFILES: { svg: true, svgFilters: false },
    FORBID_TAGS: [...FORBIDDEN_ELEMENTS],
    FORBID_ATTR: ["style"],
  });
  if (!clean || !new DOMParser().parseFromString(clean, "image/svg+xml").documentElement.matches("svg")) {
    throw new Error("SVG could not be sanitized.");
  }
  return clean;
}
