// ---------------------------------------------------------------------------
// HistoryCard — Head-to-Head History
//
// Styled to match the "Recent Matches" list on the Command screen:
//   - Small-caps section label + meta line
//   - the shared list in a card (components/List.tsx), with hairline dividers
//   - Single-line rows: date · WIN/LOSS (colored) · score
// ---------------------------------------------------------------------------

import { List, ListRow } from "@/components/List";
import DisputedMark from "@/components/command/DisputedMark";

interface HistoryRow {
  matchId: string;
  disputed: boolean;
  date: string;    // "YYYY-MM-DD"
  result: "W" | "L";
  score: string;   // "21–17, 18–21, 11–8"
  delta: number;
}

interface HistoryCardProps {
  history: HistoryRow[];
  record: string;    // "3–2"
  avgMargin: number;
}

function formatDate(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export default function HistoryCard({ history, record, avgMargin }: HistoryCardProps) {
  return (
    <div>
      {/* Section label — matches "Recent Matches" style */}
      <p className="text-sm uppercase tracking-widest text-zinc-500 mb-1">
        Head-to-Head History
      </p>
      <p className="text-sm text-zinc-500 mb-2">
        Record: {record} · Avg Margin: {avgMargin >= 0 ? `+${avgMargin.toFixed(1)}` : `${avgMargin.toFixed(1)}`}
      </p>

      {history.length === 0 ? (
        <p className="card text-small text-meta">Matches these Players play against each other appear here.</p>
      ) : (
        <List>
          {history.map((row, i) => (
            <ListRow key={i}>
              <span className="text-sm text-zinc-500 tabular-nums shrink-0">
                {formatDate(row.date)}
              </span>
              <span
                className={`text-sm font-semibold tabular-nums shrink-0 ${
                  row.result === "W" ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {row.result === "W" ? "WIN" : "LOSS"}
              </span>
              <span className="flex-1" />
              {row.disputed && <DisputedMark matchId={row.matchId} />}
              <span className="text-sm text-zinc-500 tabular-nums shrink-0">{row.score}</span>
            </ListRow>
          ))}
        </List>
      )}
    </div>
  );
}
