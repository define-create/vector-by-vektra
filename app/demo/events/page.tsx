import type { Metadata } from "next";
import { connection } from "next/server";
import { DemoEvents } from "@/components/demo/DemoEvents";
import { loadDemoEvents } from "@/lib/demo/screens";

export const metadata: Metadata = { title: "Vector demo: Events" };

/** The public demo's Events (#74, #132): one Event at a time, chosen by ?event=. */
export default async function DemoEventsPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string | string[] }>;
}) {
  await connection();
  const { event } = await searchParams;
  return <DemoEvents {...await loadDemoEvents(new Date(), typeof event === "string" ? event : undefined)} />;
}
