"use client";

// The tab bar (#115, docs/design.md): Home and Stats with an icon over their name, and Match in
// the middle as a raised round green button. It rises into the screen above it, so the tabs
// layout leaves room for it at the bottom of every screen (--spacing-tab-rise).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartBarIcon, HomeIcon, PlusIcon } from "@/components/VectorIcons";

const TAB = "flex min-h-11 min-w-11 flex-1 flex-col items-center";

const SIDE_TABS = [
  { label: "Home", href: "/command", Icon: HomeIcon },
  { label: "Stats", href: "/stats", Icon: ChartBarIcon },
] as const;

const MATCH = "/enter";

export default function BottomNav() {
  const pathname = usePathname();
  const isOpen = (href: string) => pathname.startsWith(href);
  const current = (href: string) => (isOpen(href) ? ("page" as const) : undefined);

  const [home, stats] = SIDE_TABS.map(({ label, href, Icon }) => (
    <Link
      key={href}
      href={href}
      aria-current={current(href)}
      className={`${TAB} justify-center gap-1 transition-colors ${isOpen(href) ? "text-action-text" : "text-meta"}`}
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
          <Link href={MATCH} aria-current={current(MATCH)} aria-label="Record a Match" className={`${TAB} gap-1 text-sub`}>
            <span className="-mt-5 flex size-14 items-center justify-center rounded-full bg-action text-action-ink ring-6 ring-background">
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
