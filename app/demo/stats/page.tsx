import type { Metadata } from "next";
import { connection } from "next/server";
import { DemoStats } from "@/components/demo/DemoStats";
import { loadDemoStats } from "@/lib/demo/screens";

export const metadata: Metadata = { title: "Vector demo: Match Statistics" };

/** The public demo's Match Statistics (#75): invented data, open without signing in. */
export default async function DemoStatsPage() {
  // At request time, so the invented Matches are always recent.
  await connection();
  return <DemoStats {...await loadDemoStats()} />;
}
