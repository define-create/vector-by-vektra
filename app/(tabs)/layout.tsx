import BottomNav from "@/components/nav/BottomNav";
import TopHeader from "@/components/nav/TopHeader";
import { getServerSession } from "next-auth";
import { connection } from "next/server";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { clubsOf, openClubOf, type ClubChoice } from "@/lib/services/open-club";

export default async function TabsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Only at request time, never while building: there's no database then.
  await connection();
  // The open Club, and the Clubs to switch between (#78).
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  let open: { id: string; name: string; closed: boolean } | null = null;
  let clubs: ClubChoice[] = [];
  // The Player's name, for the initials on the Profile button (#114), as Profile shows it.
  let playerName: string | null = null;
  if (userId) {
    let player: { displayName: string } | null;
    let user: { displayName: string | null } | null;
    [open, clubs, player, user] = await Promise.all([
      openClubOf(prisma, userId),
      clubsOf(prisma, userId),
      prisma.player.findFirst({ where: { userId, deletedAt: null }, select: { displayName: true } }),
      prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } }),
    ]);
    playerName = player?.displayName ?? user?.displayName ?? null;
  }

  return (
    // One screen tall, less the test-site strip when there is one (0 in production).
    <div className="flex h-[calc(100dvh_-_var(--test-strip-height,0px))] flex-col overflow-hidden">
      <TopHeader clubName={open?.name ?? null} clubs={clubs} openClubId={open?.id ?? null} closed={open?.closed} playerName={playerName} />
      {/* Main content scrolls within this container — header and footer are part of flex flow */}
      <main className="flex-1 min-w-0 overflow-x-hidden overflow-y-auto mx-auto w-full max-w-xl">{children}</main>
      <BottomNav />
    </div>
  );
}
