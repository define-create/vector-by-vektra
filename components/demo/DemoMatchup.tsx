import ProjectionCard from "@/components/matchups/ProjectionCard";
import HistoryCard from "@/components/matchups/HistoryCard";
import type { DemoLineup, DemoMatchupData } from "@/lib/demo/screens";
import { DemoFrame } from "./DemoFrame";
import { DemoTag } from "./DemoTag";

const SLOTS: { key: keyof DemoLineup; label: string }[] = [
  { key: "partner", label: "Partner" },
  { key: "opp1", label: "Opponent 1" },
  { key: "opp2", label: "Opponent 2" },
];

/**
 * The demo's Matchup Projection (#75): the invented Player with a partner
 * against two opponents. Choosing Players loads the screen again with them in
 * the address, so nothing is saved. There's no Share and no Invite: both write.
 */
export function DemoMatchup({ clubName, viewer, players, lineup, projection }: DemoMatchupData) {
  return (
    <DemoFrame clubName={clubName} active="matchup">
      <div className="flex flex-col gap-6 p-5 pb-8">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold text-zinc-50">Matchup Projection</h1>
            <DemoTag />
          </div>
          <p className="text-sm text-zinc-500">
            {viewer.name} and a partner against two opponents: the win probability and fair-line favorite.
          </p>
        </div>

        <form method="get" action="/demo/matchup" className="flex flex-col gap-3 rounded-xl border border-[#374155] p-4">
          {SLOTS.map((slot) => (
            <label key={slot.key} className="flex items-center justify-between gap-3 text-sm text-zinc-400">
              {slot.label}
              <select
                name={slot.key}
                defaultValue={lineup[slot.key]}
                className="w-48 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
              >
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button
            type="submit"
            className="self-end rounded-lg bg-zinc-100 px-3 py-2 text-sm font-medium text-zinc-900"
          >
            Show
          </button>
        </form>

        {projection && (
          <>
            <ProjectionCard
              probability={projection.probability}
              moneyline={projection.moneyline}
              ratingDiff={projection.ratingDiff}
              confidence={projection.confidence}
              minConfidence={projection.minConfidence}
              volatility={projection.volatility}
              momentum={projection.momentum}
              expectationGap={projection.expectationGap}
              expectationGapLowSample={projection.expectationGapLowSample}
              players={projection.players}
            />
            <HistoryCard history={projection.history} record={projection.record} avgMargin={projection.avgMargin} />
          </>
        )}
      </div>
    </DemoFrame>
  );
}
