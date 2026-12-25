import { TrajectorySection } from "@/components/trajectory/TrajectorySection";
import type { DemoStatsData } from "@/lib/demo/screens";
import { DemoFrame } from "./DemoFrame";

/** The demo's Match Statistics (#75): the invented Player's Trajectory over each time range. */
export function DemoStats({ clubName, viewerName, byHorizon }: DemoStatsData) {
  return (
    <DemoFrame clubName={clubName} active="stats">
      <p className="px-5 pt-4 text-sm text-zinc-500">You&apos;re looking around as {viewerName}.</p>
      <TrajectorySection demo={byHorizon} />
    </DemoFrame>
  );
}
