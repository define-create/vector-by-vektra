import { TrajectorySection } from "@/components/trajectory/TrajectorySection";
import type { DemoStatsData } from "@/lib/demo/screens";
import { DemoFrame } from "./DemoFrame";
import { DemoStatsTabs } from "./DemoStatsTabs";

/** The Demo's Match Stats (#75, #132): the invented Player's Trajectory over each time range. */
export function DemoStats({ clubName, byHorizon }: DemoStatsData) {
  return (
    <DemoFrame clubName={clubName} tab="stats">
      <DemoStatsTabs open="stats">
        <TrajectorySection demo={byHorizon} />
      </DemoStatsTabs>
    </DemoFrame>
  );
}
