/** Minimal inline icon set (24×24, stroke = currentColor). */
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 20, ...props }: P, children: React.ReactNode) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {children}
    </svg>
  );
}

export const IconHome = (p: P) =>
  base(p, <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></>);
export const IconBook = (p: P) =>
  base(p, <><path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 0-2 2V5Z" /><path d="M19 17H6a2 2 0 0 0-2 2" /></>);
export const IconBasket = (p: P) =>
  base(p, <><path d="M4 10h16l-1.5 9a2 2 0 0 1-2 1.7h-9a2 2 0 0 1-2-1.7L4 10Z" /><path d="m8 10 3-6M16 10l-3-6" /></>);
export const IconCalendar = (p: P) =>
  base(p, <><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M4 10h16M8 3v4M16 3v4" /></>);
export const IconCart = (p: P) =>
  base(p, <><path d="M3 4h2l2.4 12.2a2 2 0 0 0 2 1.6h7.5a2 2 0 0 0 2-1.6L20.5 8H6" /><circle cx="10" cy="21" r="1" /><circle cx="17" cy="21" r="1" /></>);
export const IconPlus = (p: P) => base(p, <path d="M12 5v14M5 12h14" />);
export const IconHeart = ({ filled, ...p }: P & { filled?: boolean }) =>
  base(
    { ...p, fill: filled ? "currentColor" : "none" },
    <path d="M12 20.5s-7.5-4.6-9.3-9A5.1 5.1 0 0 1 12 6.6a5.1 5.1 0 0 1 9.3 4.8c-1.8 4.5-9.3 9.1-9.3 9.1Z" />
  );
export const IconClock = (p: P) =>
  base(p, <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
export const IconFlame = (p: P) =>
  base(p, <path d="M12 21c3.9 0 6.5-2.4 6.5-6 0-2.5-1.6-4.4-2.9-6-.4 1-.9 1.8-1.9 2.4C13.6 9 13 6 9.8 3c.3 3-1 4.5-2.2 6-1.2 1.4-2.1 3-2.1 5.5 0 4 2.6 6.5 6.5 6.5Z" />);
export const IconUsers = (p: P) =>
  base(p, <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 5a3.5 3.5 0 0 1 0 6.7M21.5 20a6.5 6.5 0 0 0-4.5-6" /></>);
export const IconCheck = (p: P) => base(p, <path d="m4.5 12.5 5 5 10-11" />);
export const IconX = (p: P) => base(p, <path d="M6 6l12 12M18 6 6 18" />);
export const IconSearch = (p: P) =>
  base(p, <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.8-3.8" /></>);
export const IconPencil = (p: P) =>
  base(p, <path d="M4 20h4L20 8a2.4 2.4 0 0 0-4-4L4 16v4Z" />);
export const IconTrash = (p: P) =>
  base(p, <><path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13" /></>);
export const IconAlert = (p: P) =>
  base(p, <><path d="M12 3 2.5 20h19L12 3Z" /><path d="M12 10v4M12 17.2v.3" /></>);
export const IconChevronLeft = (p: P) => base(p, <path d="m14.5 5-7 7 7 7" />);
export const IconChevronRight = (p: P) => base(p, <path d="m9.5 5 7 7-7 7" />);
export const IconLogout = (p: P) =>
  base(p, <><path d="M14 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8" /><path d="m17 8 4 4-4 4M21 12H10" /></>);
export const IconSparkle = (p: P) =>
  base(p, <path d="M12 3c.6 3.9 2.2 5.5 6 6-3.8.5-5.4 2.1-6 6-.6-3.9-2.2-5.5-6-6 3.8-.5 5.4-2.1 6-6ZM19 15c.3 1.8 1 2.6 2.8 2.9-1.8.3-2.5 1-2.8 2.8-.3-1.8-1-2.5-2.8-2.8 1.8-.3 2.5-1.1 2.8-2.9Z" />);
export const IconCamera = (p: P) =>
  base(p, <><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13.5" r="3.5" /></>);
export const IconArrowUp = (p: P) => base(p, <path d="M12 19V5m-6 6 6-6 6 6" />);
export const IconArrowDown = (p: P) => base(p, <path d="M12 5v14m6-6-6 6-6-6" />);
export const IconBowl = (p: P) =>
  base(p, <><path d="M3.5 11h17a8.5 8.5 0 0 1-17 0Z" /><path d="M7 11c0-2 1.5-2.5 1.5-4M11.5 11c0-2 1.5-2.5 1.5-4M16 11c0-2 1.5-2.5 1.5-4" /></>);
export const IconDrop = (p: P) =>
  base(p, <path d="M12 3.5s6 6.6 6 10.5a6 6 0 0 1-12 0c0-3.9 6-10.5 6-10.5Z" />);
export const IconWatch = (p: P) =>
  base(p, <><rect x="7" y="6.5" width="10" height="11" rx="3" /><path d="M9 6.5 9.7 3h4.6L15 6.5M9 17.5 9.7 21h4.6l.7-3.5M12 10v2.5l1.8 1" /></>);
