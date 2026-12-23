import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { getNewPlayerState } from "@/lib/services/preview-mode";
import { buildDemoTrajectoryData } from "@/lib/services/demo-command-data";
import { PreviewBanner } from "@/components/PreviewBanner";
import { TrajectorySection, type TrajectoryData } from "@/components/trajectory/TrajectorySection";

export default async function TrajectoryPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/sign-in");

  // A new Player, or an Account with no Player yet, sees labelled examples (#72).
  const newPlayer = await getNewPlayerState(session.user.id);
  const showPreview = newPlayer.isNew;
  let preview: TrajectoryData | undefined;
  if (showPreview) {
    preview = buildDemoTrajectoryData(newPlayer.displayName ?? session.user.name ?? "You");
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      {showPreview && <PreviewBanner />}
      <TrajectorySection previewOverride={preview} />
    </div>
  );
}
