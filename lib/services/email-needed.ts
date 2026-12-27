// What needs an email: a Guest (ADR 0003) is asked to add one on their
// Profile first, without losing anything. Club merges (#86) and Honours (#90)
// need one.

import type { PrismaClient } from "@/app/generated/prisma/client";
import { isGuest } from "@/lib/guests";

/** Whether the Account has an email, so isn't a Guest. */
export async function hasEmail(db: Pick<PrismaClient, "user">, userId: string) {
  const account = await db.user.findUnique({ where: { id: userId }, select: { guestSince: true } });
  return account !== null && !isGuest(account);
}
