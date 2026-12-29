"use client";

// The tab bar (#115, docs/design.md): Home and Stats with an icon over their name, and Match in
// the middle as a raised round green button. It rises --spacing-tab-rise above the bar, ring
// included, and every tab screen leaves that much room at its bottom (the tabs template).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartBarIcon, HomeIcon, PlusIcon } from "@/components/VectorIcons";

const TAB_CLASSES = "flex min-h-11 min-w-11 flex-1 flex-col items-center";

const SIDE_TABS = [
  { label: "Home", href: "/command", Icon: HomeIcon },
  { label: "Stats", href: "/stats", Icon: ChartBarIcon },
] as const;

const MATCH_HREF = "/enter";

export default function BottomNav() {
  const pathname = usePathname();
  const isOpen = (href: string) => pathname.startsWith(href);
  const current = (href: string) => (isOpen(href) ? ("page" as const) : undefined);

  const [home, stats] = SIDE_TABS.map(({ label, href, Icon }) => (
    <Link
      key={href}
      href={href}
      aria-current={current(href)}
      className={`${TAB_CLASSES} justify-center gap-1 transition-colors ${isOpen(href) ? "text-action-text" : "text-meta"}`}
    >
      <Icon size={24} />
      <span className="text-xs font-semibold">{label}</span>
    </Link>
  ));

  return (
    <nav className="relative z-10 shrink-0 border-t border-zinc-800 bg-background pb-safe">
      <div className="mx-auto w-full max-w-xl">
        <div className="flex h-17">
          {home}
          <Link href={MATCH_HREF} aria-current={current(MATCH_HREF)} aria-label="Record a Match" className={`${TAB_CLASSES} gap-1`}>
            <span className="-mt-[calc(var(--spacing-tab-rise)_-_6px)] flex size-14 items-center justify-center rounded-full bg-action text-action-ink ring-6 ring-background">
              <PlusIcon size={28} line={2.25} />
            </span>
            <span aria-hidden="true" className="text-xs font-semibold text-sub">
              Match
            </span>
          </Link>
          {stats}
        </div>
      </div>
    </nav>
  );
}
