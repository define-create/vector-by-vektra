import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { DisplayNameEdit } from "@/components/command/DisplayNameEdit";
import { OptOutPredictionsToggle } from "./OptOutPredictionsToggle";
import { ChangePasswordForm } from "./ChangePasswordForm";
import { SignOutButton } from "./SignOutButton";
import { LeaveClubButton } from "./LeaveClubButton";
import { AddEmailButton } from "./AddEmailButton";
import { NO_CLUB } from "@/lib/clubs";
import { openClubOf } from "@/lib/services/open-club";
import { honoursHeldBy } from "@/lib/services/honours";
import { HonoursHeld } from "@/components/players/HonoursHeld";

export default async function ProfilePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/sign-in");

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { displayName: true },
  });

  const myPlayer = await prisma.player.findFirst({
    where: { userId: session.user.id, deletedAt: null },
    select: { id: true, displayName: true, optOutPredictions: true },
  });
  // The Honours they hold, with the notes that came with them (#90).
  const honours = myPlayer ? await honoursHeldBy(prisma, myPlayer.id) : [];

  const displayName = myPlayer?.displayName ?? user?.displayName ?? "";

  // The open Club, to leave (#85): only one the Account is in, as a Member or
  // with a role, not one the Vector Team has open without being in it.
  const club = await openClubOf(prisma, session.user.id);
  const inClub =
    club.id !== NO_CLUB &&
    ((await prisma.clubMember.count({
      where: { clubId: club.id, leftAt: null, player: { userId: session.user.id, deletedAt: null } },
    })) > 0 ||
      (await prisma.clubRole.count({ where: { clubId: club.id, userId: session.user.id } })) > 0);

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="px-5 pt-6 pb-4">
        <h1 className="text-2xl font-bold text-zinc-50">Profile</h1>
      </div>

      {/* Email */}
      <div className="mx-5 mb-3 rounded-xl bg-zinc-800/60 px-4 py-3 flex flex-col gap-1">
        <div className="flex items-center justify-between">
          <span className="text-sm text-zinc-400">Email</span>
          {/* A Guest has none: its placeholder address is never shown (#60). */}
          <span className="text-sm text-zinc-200">{session.user.guest ? "None yet (Guest)" : session.user.email}</span>
        </div>
        {/* ...and can add one here (#103). */}
        {session.user.guest && <AddEmailButton />}
      </div>

      {/* Display Name */}
      <div className="mx-5 mb-3 rounded-xl bg-zinc-800/60 px-4 py-3 flex items-center justify-between">
        <span className="text-sm text-zinc-400">Display name</span>
        <DisplayNameEdit displayName={displayName} />
      </div>

      <HonoursHeld honours={honours} />

      {/* Prediction opt-in */}
      {myPlayer && (
        <div className="mx-5 mb-3 rounded-xl bg-zinc-800/60 px-4 py-3">
          <OptOutPredictionsToggle optOutPredictions={myPlayer.optOutPredictions} />
        </div>
      )}

      {/* Change Password: a Guest has none */}
      {!session.user.guest && (
        <div className="mx-5 mb-3 rounded-xl bg-zinc-800/60 px-4 py-4">
          <p className="text-sm font-semibold text-zinc-200 mb-3">Change Password</p>
          <ChangePasswordForm />
        </div>
      )}
      {/* What will always be free (#89) */}
      <Link
        href="/free-forever"
        className="mx-5 mb-3 rounded-xl bg-zinc-800/60 px-4 py-3 flex items-center justify-between text-sm text-zinc-200 hover:bg-zinc-800 transition-colors"
      >
        Free forever
        <span aria-hidden="true" className="text-zinc-500">›</span>
      </Link>

      {inClub && (
        <div className="mx-5 mb-3">
          <LeaveClubButton clubId={club.id} clubName={club.name} />
        </div>
      )}

      {/* Sign Out + Close */}
      <div className="mx-5 mb-5 mt-auto pt-4 flex gap-3">
        <SignOutButton guest={session.user.guest} />
        <Link
          href="/command"
          className="flex-1 rounded-xl border border-zinc-700 px-4 py-3 text-center text-sm font-semibold text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100 transition-colors"
        >
          Close
        </Link>
      </div>
    </div>
  );
}
