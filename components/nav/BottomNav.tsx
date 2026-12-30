"use client";

// The tab bar (#115, docs/design.md): Home and Stats with an icon over their name, and Match in
// the middle as a raised round green button. It rises --spacing-tab-rise above the bar, ring
// included, and every tab screen leaves that much room at its bottom (the tabs template).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartBarIcon, HomeIcon, PlusIcon } from "@/components/VectorIcons";

const TAB_CLASSES = "flex min-h-11 min-w-11 flex-1 flex-col items-center";

type Tab = "home" | "stats" | "match";

/** Where each tab goes, and which is open: the app's own by default, the open one found from the address. */
export interface TabLinks {
  home: string;
  stats: string;
  match: string;
  /** The open tab. The Demo says which, since all its addresses start /demo. */
  open?: Tab;
}

const APP_TABS: TabLinks = { home: "/command", stats: "/stats", match: "/enter" };

export default function BottomNav({ tabs = APP_TABS }: { tabs?: TabLinks }) {
  const pathname = usePathname();
  const isOpen = (tab: Tab) => (tabs.open ? tabs.open === tab : pathname.startsWith(tabs[tab]));
  const current = (tab: Tab) => (isOpen(tab) ? ("page" as const) : undefined);

  const [home, stats] = ([
    { tab: "home", label: "Home", Icon: HomeIcon },
    { tab: "stats", label: "Stats", Icon: ChartBarIcon },
  ] as const).map(({ tab, label, Icon }) => (
    <Link
      key={tab}
      href={tabs[tab]}
      aria-current={current(tab)}
      className={`${TAB_CLASSES} justify-center gap-1 transition-colors ${isOpen(tab) ? "text-action-text" : "text-meta"}`}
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
          <Link href={tabs.match} aria-current={current("match")} aria-label="Record a Match" className={`${TAB_CLASSES} gap-1`}>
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
