import { getCommandData, type CommandFilter } from "@/lib/services/command";
import EditableMatchesList from "@/components/command/EditableMatchesList";

/** The Matches the user recorded today and can still fix. */
export default async function EditableMatchesSection({
  userId,
  filter,
}: {
  userId: string;
  filter?: CommandFilter;
}) {
  const data = await getCommandData(userId, filter);
  return <EditableMatchesList matches={data.editableMatches} />;
}
