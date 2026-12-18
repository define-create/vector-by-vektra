import RecordedForYouList from "@/components/command/RecordedForYouList";
import { getRecordedForYou } from "@/lib/services/recorded-for-you";

/** The user's Matches that others recorded in the last 7 days, whatever the filter. */
export default async function RecordedForYouSection({ userId }: { userId: string }) {
  const { matches, unseen } = await getRecordedForYou(userId);
  return <RecordedForYouList matches={matches} unseen={unseen} />;
}
