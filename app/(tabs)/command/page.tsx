import { Suspense } from "react";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { type CommandFilter } from "@/lib/services/command";
import { getNewPlayerState } from "@/lib/services/preview-mode";
import { getClubHome } from "@/lib/services/club-home";
import { prisma } from "@/lib/db";
import { databaseSourceFor } from "@/lib/screen-data/database";
import { openClubIdOf } from "@/lib/services/open-club";
import { NO_CLUB } from "@/lib/clubs";
import { buildDemoCommandData } from "@/lib/services/demo-command-data";
import { PreviewBanner } from "@/components/PreviewBanner";
import { ClubSnapshot } from "@/components/command/ClubSnapshot";
import { FirstMatchPrompt } from "@/components/command/FirstMatchPrompt";
import { GuestAdminEmailPrompt } from "@/components/command/GuestAdminEmailPrompt";
import { guestAdminEmailAsk } from "@/lib/services/guest-admin-email";
import { ClubMergeNotices } from "@/components/command/ClubMergeNotices";
import { unseenMergeNotices } from "@/lib/services/club-merge";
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
  searchParams: Promise<{ from?: string; to?: string; tag?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/sign-in");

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
  // A new Player (fewer than 5 Matches, or no Player yet) sees their Club, a
  // clear next step and labelled examples instead of empty cards (#71).
  const newPlayer = await getNewPlayerState(userId);
  const showPreview = newPlayer.isNew;
  let previewData: ReturnType<typeof buildDemoCommandData> | undefined;
  if (showPreview) {
    previewData = buildDemoCommandData(newPlayer.displayName ?? session.user.name ?? "You");
  }

  return (
    <div className="flex flex-col">
      <Suspense fallback={null}>
        <ClubMergeNoticesLoader userId={userId} />
      </Suspense>
      {session.user.guest === true && (
        <Suspense fallback={null}>
          <GuestAdminEmailPromptLoader userId={userId} />
        </Suspense>
      )}
      {showPreview && (
        <>
          <FirstMatchPrompt matchCount={newPlayer.matchCount} hasPlayer={newPlayer.hasPlayer} />
          <Suspense fallback={null}>
            <NewPlayerClub userId={userId} />
          </Suspense>
          <PreviewBanner />
        </>
      )}

      <Suspense fallback={<RatingCardSkeleton />}>
        <RatingCard userId={userId} filter={filter} previewOverride={previewData} />
      </Suspense>

      <Suspense fallback={<DriversGridSkeleton />}>
        <DriversGrid userId={userId} filter={filter} previewOverride={previewData} />
      </Suspense>

      <div className="border-t border-zinc-800/40" />

      {/* No skeletons: these two cards are there only when there's something in them. */}
      <Suspense fallback={null}>
        <DisputesSection userId={userId} />
      </Suspense>

      <Suspense fallback={null}>
        <RecordedForYouSection userId={userId} />
      </Suspense>

      <Suspense fallback={<MatchHistorySectionSkeleton />}>
        <MatchHistorySection userId={userId} filter={filter} previewOverride={previewData} />
      </Suspense>

      {!showPreview && (
        <Suspense fallback={<EditableMatchesSkeleton />}>
          <EditableMatchesSection userId={userId} filter={filter} />
        </Suspense>
      )}
    </div>
  );
}

/** The open Club, real, on a new Player's Home (#71, #79). */
async function NewPlayerClub({ userId }: { userId: string }) {
  const clubId = await openClubIdOf(prisma, userId);
  // No Club yet: the first Match starts it (#83).
  if (clubId === NO_CLUB) return null;
  const [clubName, home] = await Promise.all([
    databaseSourceFor(clubId).clubName(clubId),
    getClubHome(clubId),
  ]);
  return <ClubSnapshot clubName={clubName ?? "Your Club"} home={home} />;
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
