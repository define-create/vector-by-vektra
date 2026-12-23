// The Account's name, given once by a new Account (#56). It's the name the
// Account starts its Player with, and the one shown until it has a Player.

import { type NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { MAX_NAME_LENGTH, tidyName } from "@/lib/names";

export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
  const name = tidyName(body?.name);
  if (!name) {
    return NextResponse.json({ error: `Enter your name, up to ${MAX_NAME_LENGTH} characters.` }, { status: 400 });
  }

  await prisma.user.update({ where: { id: session.user.id }, data: { displayName: name } });
  return NextResponse.json({ ok: true });
}
