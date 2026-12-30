"use client";

// The tab bar (#115, docs/design.md): Home and Stats with an icon over their name, and Match in
// the middle as a raised round green button. It rises --spacing-tab-rise above the bar, ring
// included, and every tab screen leaves that much room at its bottom (the tabs template).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartBarIcon, HomeIcon, PlusIcon } from "@/components/VectorIcons";

const TAB_CLASSES = "flex min-h-11 min-w-11 flex-1 flex-col items-center";

type Tab = "home" | "stats" | "match";

/** Where each tab goes. */
export type TabLinks = Record<Tab, string>;

const APP_LINKS: TabLinks = { home: "/command", stats: "/stats", match: "/enter" };

type Props = {
  /** The open tab, when the address doesn't say. */
  open?: Tab;
} & (
  | { links?: TabLinks; onMatch?: undefined }
  /** Match opens something on the page, such as the Demo's sheet, instead of going anywhere. */
  | { links: Omit<TabLinks, "match">; onMatch: () => void }
);

/**
 * The app's links by default, with the open tab found from the address. The Demo gives its own
 * links and says which tab is open, since all its addresses start /demo, and its Match opens a sheet.
 */
export default function BottomNav(props: Props) {
  const { open } = props;
  const links: Partial<TabLinks> & Omit<TabLinks, "match"> = props.links ?? APP_LINKS;
  const pathname = usePathname();
  const isOpen = (tab: Tab) => {
    const href = links[tab];
    return open ? open === tab : href !== undefined && pathname.startsWith(href);
  };
  const current = (tab: Tab) => (isOpen(tab) ? ("page" as const) : undefined);

  const [home, stats] = ([
    { tab: "home", label: "Home", Icon: HomeIcon },
    { tab: "stats", label: "Stats", Icon: ChartBarIcon },
  ] as const).map(({ tab, label, Icon }) => (
    <Link
      key={tab}
      href={links[tab]}
      aria-current={current(tab)}
      className={`${TAB_CLASSES} justify-center gap-1 transition-colors ${isOpen(tab) ? "text-action-text" : "text-meta"}`}
    >
      <Icon size={24} />
      <span className="text-caption font-semibold">{label}</span>
    </Link>
  ));

  const matchFace = (
    <>
      <span className="-mt-[calc(var(--spacing-tab-rise)_-_6px)] flex size-14 items-center justify-center rounded-full bg-action text-action-ink ring-6 ring-background">
        <PlusIcon size={28} line={2.25} />
      </span>
      <span aria-hidden="true" className="text-caption font-semibold text-sub">
        Match
      </span>
    </>
  );
  const match = props.onMatch ? (
    <button type="button" onClick={props.onMatch} aria-haspopup="dialog" aria-label="Record a Match" className={`${TAB_CLASSES} gap-1`}>
      {matchFace}
    </button>
  ) : (
    <Link href={links.match ?? APP_LINKS.match} aria-current={current("match")} aria-label="Record a Match" className={`${TAB_CLASSES} gap-1`}>
      {matchFace}
    </Link>
  );

  return (
    <nav className="relative z-10 shrink-0 border-t border-zinc-800 bg-background pb-safe">
      <div className="mx-auto w-full max-w-xl">
        <div className="flex h-17">
          {home}
          {match}
          {stats}
        </div>
      </div>
    </nav>
  );
}
