import { RatingCardView } from "@/app/(tabs)/command/RatingCard";
import { DriversGridView } from "@/app/(tabs)/command/DriversGrid";
import { MatchHistoryView } from "@/app/(tabs)/command/MatchHistorySection";
import type { DemoHomeData } from "@/lib/demo/screens";
import { DemoFrame } from "./DemoFrame";

/** The Demo's Home (#74, #132): the invented Player's Home, laid out as the app's. */
export function DemoHome({ clubName, data }: DemoHomeData) {
  return (
    <DemoFrame clubName={clubName} tab="home">
      <RatingCardView data={data} />
      <DriversGridView data={data} />
      <div className="border-t border-zinc-800/40" />
      <MatchHistoryView data={data} showFilter={false} opensMatches={false} />
    </DemoFrame>
  );
}
