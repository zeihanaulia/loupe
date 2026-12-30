import type { SVGProps } from "react";

/** Outline icons in the spirit of SF Symbols (DESIGN-SYSTEM §8: outline
 *  di toolbar, monochrome, tanpa logo). */
type P = SVGProps<SVGSVGElement>;

const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export const IconOpen = (p: P) => (
  <svg {...base} {...p}>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
  </svg>
);

export const IconSave = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 4h11l4 4v12H5Z" />
    <path d="M8 4v5h7V4M8 20v-6h8v6" />
  </svg>
);

export const IconSaveAs = (p: P) => (
  <svg {...base} {...p}>
    <path d="M5 4h11l4 4v12H5Z" />
    <path d="M8 4v5h7V4" />
    <path d="M15 15.5h6M18 12.5v6" />
  </svg>
);

export const IconSplitH = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
    <path d="M12 4.5v15" />
  </svg>
);

export const IconSplitV = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
    <path d="M3.5 12h17" />
  </svg>
);

export const IconMerge = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3.5" y="4.5" width="7.5" height="15" rx="1.5" />
    <rect x="13" y="4.5" width="7.5" height="15" rx="1.5" />
    <path d="M10.5 9.5h3M10.5 14.5h3" />
  </svg>
);

export const IconImage = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <circle cx="9" cy="9.5" r="1.6" />
    <path d="m4.5 17 5-5 4 4 2.5-2.5 3.5 3.5" />
  </svg>
);

export const IconSvg = (p: P) => (
  <svg {...base} {...p}>
    <path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14" />
  </svg>
);

export const IconClose = (p: P) => (
  <svg {...base} {...p}>
    <path d="m7 7 10 10M17 7 7 17" />
  </svg>
);

export const IconMagnifier = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </svg>
);

export const IconInspector = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
    <path d="M15 4.5v15" />
    <path d="M6.5 8.5h5M6.5 12h5M6.5 15.5h3" />
  </svg>
);

export const IconMore = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
  </svg>
);

export const IconZoomIn = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M11 8v6M8 11h6M16 16l4.5 4.5" />
  </svg>
);

export const IconZoomOut = (p: P) => (
  <svg {...base} {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M8 11h6M16 16l4.5 4.5" />
  </svg>
);

export const IconZoomFit = (p: P) => (
  <svg {...base} {...p}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </svg>
);

export const IconSidebar = (p: P) => (
  <svg {...base} {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="1.5" />
    <path d="M9.5 4.5v15" />
  </svg>
);
