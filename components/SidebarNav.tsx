"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";


export function SidebarNav() {
  const pathname = usePathname();
  return (
    <nav className="flex-1 px-3 py-4" aria-label="Main">
      <ul className="flex flex-col gap-0.5">
        {NAV.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                  active
                    ? "bg-brand-tint font-medium text-brand-dark"
                    : "text-foreground/80 hover:bg-background hover:text-foreground"
                }`}
              >
                {active && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-brand" aria-hidden />}
                <Icon className={active ? "text-accent" : "text-muted"} />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function svg(path: React.ReactNode) {
  return function Icon({ className = "" }: { className?: string }) {
    return (
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} className={`h-[18px] w-[18px] ${className}`} aria-hidden>
        {path}
      </svg>
    );
  };
}

const IconGrid = svg(
  <>
    <rect x="3" y="3" width="6" height="6" rx="1.5" />
    <rect x="11" y="3" width="6" height="6" rx="1.5" />
    <rect x="3" y="11" width="6" height="6" rx="1.5" />
    <rect x="11" y="11" width="6" height="6" rx="1.5" />
  </>,
);
const IconInbox = svg(
  <>
    <path d="M3 11.5 5 4h10l2 7.5V16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-4.5Z" />
    <path d="M3 11.5h4l1 2h4l1-2h4" />
  </>,
);
const IconUsers = svg(
  <>
    <circle cx="8" cy="7" r="3" />
    <path d="M2.5 17c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5" />
    <path d="M13 4.2a3 3 0 0 1 0 5.6M15 12.8c1.4.6 2.2 2 2.5 4.2" />
  </>,
);
const IconPhone = svg(
  <path d="M4 3h3l1.5 4-2 1.2a9 9 0 0 0 5.3 5.3l1.2-2L17 13v3a1 1 0 0 1-1 1A13 13 0 0 1 3 4a1 1 0 0 1 1-1Z" />,
);
const IconPlug = svg(
  <>
    <path d="M7 2v4M13 2v4" />
    <path d="M5 6h10v3a5 5 0 0 1-10 0V6Z" />
    <path d="M10 14v4" />
  </>,
);

const NAV = [
  { href: "/", label: "Overview", icon: IconGrid },
  { href: "/cases", label: "Cases", icon: IconInbox },
  { href: "/patients", label: "Patients", icon: IconUsers },
  { href: "/activity", label: "Call log", icon: IconPhone },
  { href: "/integrations", label: "Integrations", icon: IconPlug },
];
