import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { shouldShowPreview } from "@/lib/services/preview-mode";
import { buildDemoTrajectoryData } from "@/lib/services/demo-command-data";
import { PreviewBanner } from "@/components/PreviewBanner";
import { TrajectorySection, type TrajectoryData } from "@/components/trajectory/TrajectorySection";

export default async function TrajectoryPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/sign-in");

  // A new Player, or an Account with no Player yet, sees labelled examples (#72).
  const showPreview = await shouldShowPreview(session.user.id);
  let preview: TrajectoryData | undefined;
  if (showPreview) {
    const player = await prisma.player.findFirst({
      where: { userId: session.user.id, deletedAt: null },
      select: { displayName: true },
    });
    preview = buildDemoTrajectoryData(player?.displayName ?? session.user.name ?? "You");
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      {showPreview && <PreviewBanner />}
      <TrajectorySection previewOverride={preview} />
    </div>
  );
}
