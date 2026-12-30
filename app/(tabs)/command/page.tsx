import { Suspense } from "react";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { type CommandFilter } from "@/lib/services/command";
import { getNewPlayerState, type NewPlayerState } from "@/lib/services/preview-mode";
import { getLastEvent } from "@/lib/services/club-home";
import { prisma } from "@/lib/db";
import { databaseSourceFor } from "@/lib/screen-data/database";
import { openClubIdOf } from "@/lib/services/open-club";
import { NO_CLUB } from "@/lib/clubs";
import { NewPlayerHome } from "@/components/command/NewPlayerHome";
import { GuestAdminEmailPrompt } from "@/components/command/GuestAdminEmailPrompt";
import { guestAdminEmailAsk } from "@/lib/services/guest-admin-email";
import { ClubMergeNotices } from "@/components/command/ClubMergeNotices";
import { unseenMergeNotices } from "@/lib/services/club-merge";
import { askedWhenJoining } from "@/lib/services/joining";
import { JoinAskedNotice } from "@/components/command/JoinAskedNotice";
import RatingCard from "./RatingCard";
import DriversGrid from "./DriversGrid";
import MatchHistorySection from "./MatchHistorySection";
import EditableMatchesSection from "./EditableMatchesSection";
import DisputesSection from "./DisputesSection";
import RecordedForYouSection from "./RecordedForYouSection";
import {
  RatingCardSkeleton,
  DriversGridSkeleton,
  MatchHistorySectionSkeleton,
  EditableMatchesSkeleton,
} from "./skeletons";

export default async function CommandPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; tag?: string; askedAbout?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/start");

  const params = await searchParams;

  const filter: CommandFilter | undefined =
    params.from || params.to || params.tag
      ? {
          from: params.from ? new Date(params.from) : undefined,
          to: params.to ? new Date(params.to) : undefined,
          tag: params.tag,
        }
      : undefined;

  const userId = session.user.id;
  // A New Player (fewer than 5 Matches, or no Player yet) sees what comes
  // next instead of a Rating and Drivers: before the first Match, what they'll
  // get; after it, their progress and last Event (#95). All of it is real.
  const newPlayer = await getNewPlayerState(userId);
  const lastEvent = newPlayer.isNew ? await newPlayerLastEvent(userId, newPlayer) : null;
  const hasMatches = newPlayer.matchCount > 0;
  // Just joined a Club and asked to add the Matches recorded for them (#134).
  const asked = params.askedAbout ? await askedWhenJoining(userId, params.askedAbout) : null;

  return (
    <div className="flex flex-col">
      {asked && <JoinAskedNotice clubName={asked.clubName} name={asked.name} />}
      <Suspense fallback={null}>
        <ClubMergeNoticesLoader userId={userId} />
      </Suspense>
      {session.user.guest === true && (
        <Suspense fallback={null}>
          <GuestAdminEmailPromptLoader userId={userId} />
        </Suspense>
      )}
      {newPlayer.isNew ? (
        <NewPlayerHome
          name={newPlayer.displayName ?? session.user.name ?? null}
          state={newPlayer}
          lastEvent={lastEvent}
        />
      ) : (
        <>
          <Suspense fallback={<RatingCardSkeleton />}>
            <RatingCard userId={userId} filter={filter} />
          </Suspense>

          <Suspense fallback={<DriversGridSkeleton />}>
            <DriversGrid userId={userId} filter={filter} />
          </Suspense>

          <div className="border-t border-zinc-800/40" />
        </>
      )}

      {/* No skeletons: these two cards are there only when there's something in them. */}
      <Suspense fallback={null}>
        <DisputesSection userId={userId} />
      </Suspense>

      <Suspense fallback={null}>
        <RecordedForYouSection userId={userId} />
      </Suspense>

      {hasMatches && (
        <>
          <Suspense fallback={<MatchHistorySectionSkeleton />}>
            <MatchHistorySection userId={userId} filter={filter} />
          </Suspense>

          <Suspense fallback={<EditableMatchesSkeleton />}>
            <EditableMatchesSection userId={userId} filter={filter} />
          </Suspense>
        </>
      )}
    </div>
  );
}

/** The last Event a New Player with Matches played in, in the open Club (#95). */
async function newPlayerLastEvent(userId: string, newPlayer: NewPlayerState) {
  if (!newPlayer.playerId || newPlayer.matchCount === 0) return null;
  const clubId = await openClubIdOf(prisma, userId);
  // No Club yet: the first Match starts it (#83).
  if (clubId === NO_CLUB) return null;
  return getLastEvent(databaseSourceFor(clubId), newPlayer.playerId);
}

/** "<B> is now part of <A>", once, for someone who was in a Club that was merged (#86). */
async function ClubMergeNoticesLoader({ userId }: { userId: string }) {
  const notices = await unseenMergeNotices(prisma, userId);
  return notices.length ? <ClubMergeNotices notices={notices} /> : null;
}

/** A Guest Admin is asked to add their email on a later Club Day than their Club's first (#84). */
async function GuestAdminEmailPromptLoader({ userId }: { userId: string }) {
  const clubId = await openClubIdOf(prisma, userId);
  if (clubId === NO_CLUB) return null;
  const ask = await guestAdminEmailAsk(prisma, userId, clubId, new Date());
  return ask ? <GuestAdminEmailPrompt clubId={ask.clubId} clubName={ask.clubName} /> : null;
}
