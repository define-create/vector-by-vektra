import BottomNav from "@/components/nav/BottomNav";
import TopHeader from "@/components/nav/TopHeader";
import { prisma } from "@/lib/db";
import { FOUNDERS_CLUB_ID } from "@/lib/clubs";
import { connection } from "next/server";

export default async function TabsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Only at request time, never while building: there's no database then.
  await connection();
  // Everyone is in the Founders Club until Club mode (#58).
  const club = await prisma.club.findUnique({ where: { id: FOUNDERS_CLUB_ID }, select: { name: true } });

  return (
    // One screen tall, less the test-site strip when there is one (0 in production).
    <div className="flex h-[calc(100dvh_-_var(--test-strip-height,0px))] flex-col overflow-hidden">
      <TopHeader clubName={club?.name ?? null} />
      {/* Main content scrolls within this container — header and footer are part of flex flow */}
      <main className="flex-1 min-w-0 overflow-x-hidden overflow-y-auto mx-auto w-full max-w-xl">{children}</main>
      <BottomNav />
    </div>
  );
}
