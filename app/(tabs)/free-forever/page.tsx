import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { ButtonLink } from "@/components/Button";
import { List, ListRow } from "@/components/List";

/** What will always be free (#89). Plain words, no prices. */
const FREE_FOREVER = [
  "Recording your Matches",
  "Your Rating and Trajectory",
  "Leaderboards, Events and Podiums",
  "Projections that include you",
  "Disputes and Claims",
  "Sharing",
  "Exporting your history",
  "Achievements you earn",
  "The Leaderboard of any Season your Club runs",
];

export default async function FreeForeverPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/start");

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="px-5 pt-6 pb-4">
        <h1 className="text-2xl font-bold text-zinc-50">Free forever</h1>
        <p className="mt-1 text-sm text-zinc-500">These will always be free.</p>
      </div>

      <List className="mx-5 mb-3">
        {FREE_FOREVER.map((item) => (
          <ListRow key={item}>
            <span className="text-sm text-zinc-200">{item}</span>
          </ListRow>
        ))}
      </List>

      <div className="mx-5 mb-5 mt-auto pt-4 flex">
        <ButtonLink kind="secondary" href="/profile" className="flex-1">
          Back to Profile
        </ButtonLink>
      </div>
    </div>
  );
}
