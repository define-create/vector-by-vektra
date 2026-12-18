import { getCommandData, type CommandFilter } from "@/lib/services/command";
import { disputedMatchIds } from "@/lib/services/disputes";
import EditableMatchesList from "@/components/command/EditableMatchesList";

/** The Matches the user recorded today and can still fix. */
export default async function EditableMatchesSection({
  userId,
  filter,
}: {
  userId: string;
  filter?: CommandFilter;
}) {
  const [data, disputed] = await Promise.all([getCommandData(userId, filter), disputedMatchIds(userId)]);
  return <EditableMatchesList matches={data.editableMatches} disputedIds={[...disputed]} />;
}
