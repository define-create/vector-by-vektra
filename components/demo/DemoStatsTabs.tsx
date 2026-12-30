"use client";

import { useRouter } from "next/navigation";
import { Segmented } from "@/components/Segmented";

const TABS = [
  { value: "stats", label: "Match Stats", href: "/demo/stats" },
  { value: "matchup", label: "Matchup", href: "/demo/matchup" },
  { value: "events", label: "Events", href: "/demo/events" },
] as const;

type Tab = (typeof TABS)[number]["value"];

/**
 * The Demo's Stats tabs (#132): the app's, with the same names. Each is its own Demo screen, made
 * on the server, so choosing one opens its address.
 */
export function DemoStatsTabs({ open, children }: { open: Tab; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <Segmented
      label="Stats"
      options={TABS}
      value={open}
      onChange={(tab) => {
        if (tab !== open) router.push(TABS.find((t) => t.value === tab)!.href);
      }}
      className="mx-5 mt-3"
    >
      {children}
    </Segmented>
  );
}
