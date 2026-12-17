import Link from "next/link";
import EditTimer from "@/components/command/EditTimer";
import { CLUB_TIME_ZONE } from "@/lib/time/club-day";
import type { EditableMatch } from "@/lib/services/editable-matches";

const clubTime = new Intl.DateTimeFormat("en-US", {
  timeZone: CLUB_TIME_ZONE,
  hour: "numeric",
  minute: "2-digit",
});

// Newer ICU puts a narrow no-break space before AM/PM.
const timeOf = (iso: string) => clubTime.format(new Date(iso)).replace(/\u202f/g, " ");

/**
 * Every Match the Recorder can still fix, newest first, each linking to its
 * edit screen, under one countdown to midnight (club time).
 */
export default function EditableMatchesList({
  matches,
  now = new Date(),
}: {
  matches: EditableMatch[];
  now?: Date;
}) {
  const open = matches.filter((m) => new Date(m.expiresAt) > now);
  if (open.length === 0) return null;

  return (
    <div className="px-5 pb-5">
      <div className="rounded-xl bg-zinc-800/60">
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <span className="text-sm text-zinc-400">
            {open.length === 1 ? "Today's match" : `Today's matches (${open.length})`}
          </span>
          <EditTimer expiresAt={open[0].expiresAt} />
        </div>
        <ul className="divide-y divide-zinc-700/40">
          {open.map((m) => (
            <li key={m.id}>
              <Link
                href={`/enter/edit/${m.id}`}
                className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-700/60 transition-colors"
              >
                <span className="w-16 shrink-0 text-xs text-zinc-500">{timeOf(m.recordedAt)}</span>
                <span className="flex-1 min-w-0 text-sm text-zinc-200">
                  <span>{m.team1.join(" & ")}</span>{" "}
                  <span className="font-semibold tabular-nums text-zinc-50">{m.score}</span>{" "}
                  <span>{m.team2.join(" & ")}</span>
                  {m.event && <span className="block truncate text-xs text-zinc-500">{m.event}</span>}
                </span>
                <span className="shrink-0 text-xs text-zinc-500">Edit</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
