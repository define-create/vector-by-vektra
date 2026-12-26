import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { authOptions } from "@/lib/auth";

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
  "The standings of any Season your Club runs",
];

export default async function FreeForeverPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/sign-in");

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="px-5 pt-6 pb-4">
        <h1 className="text-2xl font-bold text-zinc-50">Free forever</h1>
        <p className="mt-1 text-sm text-zinc-500">These will always be free.</p>
      </div>

      <ul className="mx-5 mb-3 flex flex-col gap-2">
        {FREE_FOREVER.map((item) => (
          <li key={item} className="rounded-xl bg-zinc-800/60 px-4 py-3 text-sm text-zinc-200">
            {item}
          </li>
        ))}
      </ul>

      <div className="mx-5 mb-5 mt-auto pt-4 flex">
        <Link
          href="/profile"
          className="flex-1 rounded-xl border border-zinc-700 px-4 py-3 text-center text-sm font-semibold text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
        >
          Back to Profile
        </Link>
      </div>
    </div>
  );
}
