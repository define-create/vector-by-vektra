import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { chooseBadge } from "@/lib/services/honours";
import { revalidateBadges } from "@/lib/revalidate-badges";

// ---------------------------------------------------------------------------
// POST { show: boolean, swapOut?: string }: the signed-in Player chooses one
// of their own given badges to show beside their name, or stops showing it
// (#111). With both places taken, `swapOut` names the chosen given badge to
// stop showing in its place, in one step. 404 for a Badge they don't hold or
// that's taken back; 409 for a third choice without a swap.
// ---------------------------------------------------------------------------

const SWAP_NEEDED = "Two Badges already show beside your name: choose one to swap out.";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { show?: unknown; swapOut?: unknown } | null;
  const swapOut = body?.swapOut ?? null;
  if (typeof body?.show !== "boolean" || (swapOut !== null && typeof swapOut !== "string")) {
    return NextResponse.json({ error: "show must be true or false, and swapOut a given badge." }, { status: 400 });
  }

  const player = await prisma.player.findFirst({ where: { userId: session.user.id, deletedAt: null }, select: { id: true } });
  if (!player) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { id } = await params;
  const show = body.show;
  const result = await prisma.$transaction((tx) =>
    chooseBadge(tx, { playerId: player.id, givenId: id, show, swapOutGivenId: swapOut }, new Date()),
  );
  if (result === "not_found") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (result === "swap_needed") return NextResponse.json({ error: SWAP_NEEDED }, { status: 409 });
  if (result === "swap_not_chosen") {
    return NextResponse.json({ error: "That Badge isn't beside your name, so it can't be swapped out." }, { status: 400 });
  }
  revalidateBadges();
  return NextResponse.json({ ok: true });
}
