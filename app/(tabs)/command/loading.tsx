import {
  RatingCardSkeleton,
  DriversGridSkeleton,
  MatchHistorySectionSkeleton,
} from "./skeletons";

export default function CommandLoading() {
  return (
    <div className="flex flex-col">
      <RatingCardSkeleton />
      <DriversGridSkeleton />
      <MatchHistorySectionSkeleton />
    </div>
  );
}
