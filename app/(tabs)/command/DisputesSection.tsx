import DisputesCard from "@/components/command/DisputesCard";
import { getMyDisputes } from "@/lib/services/my-disputes";

/** Disputes on Matches the user recorded, and those they raised, whatever the filter. */
export default async function DisputesSection({ userId }: { userId: string }) {
  return <DisputesCard {...await getMyDisputes(userId)} />;
}
