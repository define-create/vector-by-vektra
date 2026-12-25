import { ClubSnapshot } from "@/components/command/ClubSnapshot";
import { RatingCardView } from "@/app/(tabs)/command/RatingCard";
import { DriversGridView } from "@/app/(tabs)/command/DriversGrid";
import { MatchHistoryView } from "@/app/(tabs)/command/MatchHistorySection";
import type { DemoHomeData } from "@/lib/demo/screens";
import { DemoFrame } from "./DemoFrame";

/** The demo's Home (#74): the invented Club, and one of its Players' own cards. */
export function DemoHome({ clubName, viewerName, data, home }: DemoHomeData) {
  return (
    <DemoFrame clubName={clubName} active="home">
      <ClubSnapshot clubName={clubName} home={home} />
      <p className="px-5 pt-4 text-sm text-zinc-500">You&apos;re looking around as {viewerName}.</p>
      <RatingCardView data={data} />
      <DriversGridView data={data} />
      <div className="border-t border-zinc-800/40" />
      <MatchHistoryView data={data} showFilter={false} />
    </DemoFrame>
  );
}
