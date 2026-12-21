/**
 * UI glyphs Fern draws with Lucide (chevrons, check, copy, ...), inlined as
 * 24px stroke SVGs so the chrome needs no icon font.
 */
import React, {type ReactNode, type SVGProps} from 'react';

type GlyphProps = SVGProps<SVGSVGElement>;

function Lucide({children, ...props}: GlyphProps & {children: ReactNode}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}>
      {children}
    </svg>
  );
}

export const ChevronDown = (p: GlyphProps) => (
  <Lucide {...p}>
    <path d="m6 9 6 6 6-6" />
  </Lucide>
);

export const ChevronRight = (p: GlyphProps) => (
  <Lucide {...p}>
    <path d="m9 18 6-6-6-6" />
  </Lucide>
);

export const ChevronLeft = (p: GlyphProps) => (
  <Lucide {...p}>
    <path d="m15 18-6-6 6-6" />
  </Lucide>
);

export const ChevronsUpDown = (p: GlyphProps) => (
  <Lucide {...p}>
    <path d="m7 15 5 5 5-5" />
    <path d="m7 9 5-5 5 5" />
  </Lucide>
);

export const Check = (p: GlyphProps) => (
  <Lucide {...p}>
    <path d="M20 6 9 17l-5-5" />
  </Lucide>
);

export const Copy = (p: GlyphProps) => (
  <Lucide {...p}>
    <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
  </Lucide>
);

export const ExternalLink = (p: GlyphProps) => (
  <Lucide {...p}>
    <path d="M15 3h6v6" />
    <path d="M10 14 21 3" />
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  </Lucide>
);

export const ArrowUpRight = (p: GlyphProps) => (
  <Lucide {...p}>
    <path d="M7 7h10v10" />
    <path d="M7 17 17 7" />
  </Lucide>
);

export const ArrowUp = (p: GlyphProps) => (
  <Lucide {...p}>
    <path d="m5 12 7-7 7 7" />
    <path d="M12 19V5" />
  </Lucide>
);

export const Printer = (p: GlyphProps) => (
  <Lucide {...p}>
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6" />
    <rect x="6" y="14" width="12" height="8" rx="1" />
  </Lucide>
);

export const FileText = (p: GlyphProps) => (
  <Lucide {...p}>
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <path d="M10 9H8" />
    <path d="M16 13H8" />
    <path d="M16 17H8" />
  </Lucide>
);
