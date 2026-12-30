import { redirect } from "next/navigation";

/** The Demo's Events were called Leaderboards before #132: an old link still finds them. */
export default async function OldDemoLeaderboardsPage({
  searchParams,
}: {
  searchParams: Promise<{ event?: string | string[] }>;
}) {
  const { event } = await searchParams;
  redirect(typeof event === "string" ? `/demo/events?event=${encodeURIComponent(event)}` : "/demo/events");
}
