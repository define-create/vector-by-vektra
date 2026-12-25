import type { Metadata } from "next";
import { connection } from "next/server";
import { DemoLeaderboards } from "@/components/demo/DemoLeaderboards";
import { loadDemoLeaderboards } from "@/lib/demo/screens";

export const metadata: Metadata = { title: "Vector demo: Leaderboards" };

/** The public demo's Leaderboards (#74): one Event at a time, chosen by ?event=. */
export default async function DemoLeaderboardsPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string | string[] }>;
}) {
  await connection();
  const { event } = await searchParams;
  return <DemoLeaderboards {...await loadDemoLeaderboards(new Date(), typeof event === "string" ? event : undefined)} />;
}
