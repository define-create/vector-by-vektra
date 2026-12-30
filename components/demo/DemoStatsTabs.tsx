"use client";

import { useRouter } from "next/navigation";
import { Segmented } from "@/components/Segmented";
import { STATS_TABS, type StatsTab } from "@/components/stats/stats-tabs";

/** Each Stats tab's Demo screen. */
const HREF: Record<StatsTab, string> = { stats: "/demo/stats", matchup: "/demo/matchup", events: "/demo/events" };

/**
 * The Demo's Stats tabs (#132): the app's, with the same names. Each is its own Demo screen, made
 * on the server, so choosing one opens its address.
 */
export function DemoStatsTabs({ open, children }: { open: StatsTab; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <Segmented
      label="Stats"
      options={STATS_TABS}
      value={open}
      onChange={(tab) => {
        if (tab !== open) router.push(HREF[tab]);
      }}
      className="mx-5 mt-1"
    >
      {children}
    </Segmented>
  );
}
