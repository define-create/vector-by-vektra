import { revalidateTag } from "next/cache";

/** The Leaderboards and Home show Badges: they're read again after a change. */
export function revalidateBadges() {
  revalidateTag("event", "default");
  revalidateTag("command-data", "default");
}
