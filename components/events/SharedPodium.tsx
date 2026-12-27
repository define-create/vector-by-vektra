import Link from "next/link";
import { Podium } from "@/components/events/Podium";
import { type EventPlayer } from "@/lib/services/events";
import { type PodiumSnapshot } from "@/lib/services/podium-share";
import { eventSize, formatClubDay } from "@/lib/podium-words";

/** The Event's date, Club and size, as one line. */
export function podiumSubtitle(snapshot: PodiumSnapshot): string {
  return [
    formatClubDay(snapshot.date),
    snapshot.club,
    eventSize(snapshot.players, snapshot.matches),
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The page a shared Podium's link opens (#106): the snapshot as it was
 * shared, and nothing else from the Club.
 */
export function SharedPodium({ snapshot }: { snapshot: PodiumSnapshot }) {
  // The Podium takes Leaderboard rows; a snapshot has only what it shows.
  const players: EventPlayer[] = snapshot.podium.map((p, i) => ({
    id: String(i),
    displayName: p.displayName,
    rating: 0,
    wins: p.wins,
    losses: p.losses,
    rank: p.rank,
    tied: snapshot.podium.filter((q) => q.rank === p.rank).length > 1,
  }));

  return (
    <div className="min-h-screen bg-[#09090b] flex flex-col items-center">
      <div className="w-full max-w-xl border-b border-zinc-800 flex items-center justify-between px-5 py-3">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-400" />
          <span className="font-mono text-sm font-medium text-zinc-50 tracking-wider">Vector</span>
        </div>
        <span className="font-mono text-xs uppercase tracking-widest text-zinc-500">Podium</span>
      </div>

      <div className="w-full max-w-xl flex flex-col gap-6 px-5 py-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-50">{snapshot.event}</h1>
          <p className="mt-1 text-sm text-zinc-400">{podiumSubtitle(snapshot)}</p>
        </div>

        <Podium players={players} />

        <p className="text-xs text-zinc-500">
          Shared by {snapshot.sharedBy}. Results as of {formatClubDay(snapshot.sharedOn)}.
        </p>

        <Link
          href="/start"
          className="block w-full text-center bg-zinc-50 text-zinc-900 font-semibold text-sm py-4 rounded-xl hover:bg-white transition-colors"
        >
          Keep your own Club&apos;s results — join Vector
        </Link>
        <p className="text-center font-mono text-xs text-zinc-500">
          Already a member?{" "}
          <Link href="/sign-in" className="text-zinc-300 underline underline-offset-2">Sign in →</Link>
        </p>
      </div>
    </div>
  );
}
