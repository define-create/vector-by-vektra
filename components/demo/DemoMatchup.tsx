import ProjectionCard from "@/components/matchups/ProjectionCard";
import HistoryCard from "@/components/matchups/HistoryCard";
import type { DemoLineup, DemoMatchupData } from "@/lib/demo/screens";
import { DemoFrame } from "./DemoFrame";
import { DemoStatsTabs } from "./DemoStatsTabs";
import { Button } from "@/components/Button";
import { Picker } from "@/components/Field";

const SLOTS: { key: keyof DemoLineup; label: string }[] = [
  { key: "partner", label: "Partner" },
  { key: "opp1", label: "Opponent 1" },
  { key: "opp2", label: "Opponent 2" },
];

/**
 * The Demo's Matchup Projection (#75, #132): the invented Player with a partner
 * against two opponents. Choosing Players loads the screen again with them in
 * the address, so nothing is saved. There's no Share and no Invite: both write.
 */
export function DemoMatchup({ clubName, viewer, players, lineup, projection }: DemoMatchupData) {
  return (
    <DemoFrame clubName={clubName} tab="stats">
      <DemoStatsTabs open="matchup">
        <div className="flex flex-col gap-6 p-5 pb-8">
          <div>
            <h1 className="text-3xl font-bold text-zinc-50">Matchup Projection</h1>
            <p className="text-sm text-meta">
              {viewer.name} and a partner against two opponents: the win probability and fair-line favorite.
            </p>
          </div>

          <form method="get" action="/demo/matchup" className="card flex flex-col gap-3">
            {SLOTS.map((slot) => (
              <Picker key={slot.key} label={slot.label} name={slot.key} defaultValue={lineup[slot.key]}>
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Picker>
            ))}
            <Button kind="main" full type="submit">
              Show
            </Button>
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
      </DemoStatsTabs>
    </DemoFrame>
  );
}
