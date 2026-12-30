import { List, ListRow } from "@/components/List";
import DisputedMark from "@/components/command/DisputedMark";
import { type EventMatch } from "@/lib/services/events";

interface EventMatchListProps {
  matches: EventMatch[];
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function EventMatchList({ matches }: EventMatchListProps) {
  return (
    <div>
      <p className="text-sm uppercase tracking-widest text-zinc-500 mb-2">Matches</p>
      {matches.length === 0 ? (
        <p className="card text-small text-meta">Matches recorded under this Event appear here.</p>
      ) : (
        <List>
          {matches.map((m) => (
            <ListRow key={m.id}>
              {/* Date */}
              <span className="text-sm text-zinc-500 tabular-nums shrink-0">
                {formatDate(m.matchDate)}
              </span>

              {/* WIN / LOSS badge */}
              <span
                className={`text-sm font-semibold shrink-0 w-10 ${
                  m.team1Won ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {m.team1Won ? "WIN" : "LOSS"}
              </span>

              {/* Teams — flex-1 middle */}
              <span className="text-sm text-zinc-300 flex-1 min-w-0">
                <span className="text-zinc-200">{m.team1Names.join(" & ")}</span>
                <span className="text-zinc-500"> vs </span>
                <span className="text-zinc-400">{m.team2Names.join(" & ")}</span>
                {m.disputed && (
                  <>
                    {" "}
                    <DisputedMark matchId={m.id} from="stats" />
                  </>
                )}
              </span>

              {/* Score */}
              <span className="text-sm text-zinc-500 tabular-nums shrink-0">{m.score}</span>
            </ListRow>
          ))}
        </List>
      )}
    </div>
  );
}
