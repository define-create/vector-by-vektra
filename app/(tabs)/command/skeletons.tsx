import { LoadingRows, LoadingShape } from "@/components/LoadingRows";

/** Your Rating while it loads (#139): one shape the card's size. */
export function RatingCardSkeleton() {
  return (
    <div className="px-5 pt-2">
      <LoadingShape label="Loading your Rating" className="h-[191px] rounded-card" />
    </div>
  );
}

/** Key Drivers while they load: the label, and one shape the card's size. */
export function DriversGridSkeleton() {
  return (
    <div className="px-5 pt-6">
      <p className="mb-2.5 text-label text-meta">Key Drivers</p>
      <LoadingShape label="Loading your Key Drivers" className="h-24 rounded-card" />
    </div>
  );
}

/** Recent Matches while they load: the label, and five rows. */
export function MatchHistorySectionSkeleton() {
  return (
    <div className="px-5 pb-5 pt-6">
      <p className="mb-2.5 text-label text-meta">Recent Matches</p>
      <LoadingRows label="Loading your Matches" rows={5} />
    </div>
  );
}

export function EditableMatchesSkeleton() {
  return (
    <div className="px-5 pb-5 animate-pulse">
      <div className="h-12 rounded-card bg-zinc-800/40" />
    </div>
  );
}
