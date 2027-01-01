import type { ReactElement } from "react";

export type ViewKey = "dashboard" | "shipments" | "docs" | "vision" | "quotes" | "tools" | "leads" | "audit" | "carriers" | "contacts" | "workflows";

const NAV_PATHS: Record<ViewKey, ReactElement> = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
      <rect x="14" y="14" width="7" height="7" />
    </>
  ),
  shipments: (
    <>
      <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
      <path d="M4 7.5l8 4.5 8-4.5" />
      <path d="M12 12v9" />
    </>
  ),
  docs: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
      <path d="M9 12h6M9 16h6" />
    </>
  ),
  vision: (
    <>
      <rect x="3" y="7" width="18" height="13" />
      <circle cx="12" cy="13" r="3" />
      <path d="M8 7l1.5-3h5L16 7" />
    </>
  ),
  quotes: (
    <>
      <rect x="5" y="3" width="14" height="18" />
      <path d="M8 8h8M8 12h5M8 16h3" />
    </>
  ),
  tools: (
    <>
      <path d="M14.7 6.3a4 4 0 00-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.6 2.6-2-2 2.6-2.6z" />
    </>
  ),
  leads: (
    <>
      <path d="M4 6h16v12H4z" />
      <path d="M4 8l8 5 8-5" />
    </>
  ),
  audit: (
    <>
      <rect x="5" y="3" width="14" height="18" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </>
  ),
  carriers: (
    <>
      <path d="M3 16l9-4 9 4-2 4H5l-2-4z" />
      <path d="M12 12V5M8 5h8" />
    </>
  ),
  contacts: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3 3-5 6-5s6 2 6 5" />
      <path d="M16 5a3 3 0 010 6" />
      <path d="M18 20c0-2-1-4-3-5" />
    </>
  ),
  workflows: (
    <>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="18" cy="12" r="2.5" />
      <circle cx="6" cy="18" r="2.5" />
      <path d="M8.5 7.2l7 4.3M15.5 13.2l-7 4.3" />
    </>
  ),
};

// Bộ icon nét mảnh đồng nhất 16px, stroke 1.6 (Theme B "Bàn điều phối").
export function NavIcon({ view, size = 16 }: { view: ViewKey; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {NAV_PATHS[view]}
    </svg>
  );
}

export function BrandMark() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 26 26"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="14" width="22" height="4" fill="currentColor" stroke="none" />
      <rect x="5" y="6" width="6" height="8" />
      <rect x="15" y="4" width="6" height="10" />
    </svg>
  );
}

export function ThemeIcon({ theme }: { theme: "light" | "dark" }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {theme === "dark" ? (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
        </>
      ) : (
        <>
          <path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z" />
        </>
      )}
    </svg>
  );
}

export function MenuIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

export function TrashIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

export function BellIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21a2 2 0 0 0 4 0" />
    </svg>
  );
}

export function UsersIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 20c.6-3.3 2.8-5.2 5.5-5.2s4.9 1.9 5.5 5.2" />
      <path d="M16 5.2a3 3 0 0 1 0 5.6" />
      <path d="M17.4 14.9c1.8.7 3 2.3 3.4 5.1" />
    </svg>
  );
}
