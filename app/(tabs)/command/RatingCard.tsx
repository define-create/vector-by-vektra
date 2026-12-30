import { getCommandData, type CommandData } from "@/lib/services/command";
import { MetricInfoSheet } from "@/components/command/MetricInfoSheet";
import { TrajectoryGraph } from "@/components/command/TrajectoryGraph";
import { StatusTag } from "@/components/StatusTag";
import { isRatingGain, ratingChangeLabel } from "@/lib/match-words";
import { METRIC_INFO, clubAverageStanding, lastTenChange } from "./helpers";

export default async function RatingCard({ userId }: { userId: string }) {
  const data = await getCommandData(userId);
  return <RatingCardView data={data} />;
}

/**
 * Your Rating, one card (#139): the Club average tag, the Big number, the change over the last
 * 10 Matches and the Trajectory across its foot, a dot on each Match. For data from any source: the Demo shows it too.
 */
export function RatingCardView({ data }: { data: CommandData }) {
  const standing =
    data.rating !== null && data.communityStats !== null
      ? clubAverageStanding(data.rating, data.communityStats.avg)
      : null;
  const change = lastTenChange(data.ratingHistory);
  const hasTrajectory = data.ratingHistory.length >= 2;

  return (
    <section aria-label="Your Rating" className="px-5 pt-2">
      <div className={`card overflow-hidden ${hasTrajectory ? "pb-0" : ""}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <p className="text-[15px] leading-5.5 font-semibold text-sub">Your Rating</p>
            <MetricInfoSheet metric={METRIC_INFO.rating} />
          </div>
          {standing && <StatusTag tone={standing.tone}>{standing.words}</StatusTag>}
        </div>
        <div className="mt-1.5 flex items-baseline gap-x-2.5">
          <p className="text-big text-ink">{data.rating !== null ? Math.round(data.rating) : "—"}</p>
          {change !== null && (
            <p className="flex items-baseline gap-x-1.5">
              <span className={`text-[15px] font-semibold tabular-nums ${isRatingGain(change) ? "text-win" : "text-loss"}`}>
                {ratingChangeLabel(change)}
              </span>
              <span className="text-small text-meta">last 10 Matches</span>
            </p>
          )}
        </div>
        {hasTrajectory && (
          <div className="mt-3">
            <TrajectoryGraph history={data.ratingHistory} />
          </div>
        )}
      </div>
    </section>
  );
}
