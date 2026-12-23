// What a new Account is made with: a unique handle from its name, and no
// usable password until one is set. Code sign-up (#56) and Guests (#60) both
// make Accounts this way.

import crypto from "crypto";
import { prisma } from "@/lib/db";

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 30) || "user";
}

/** The first free handle from this name: "sam", then "sam2", "sam3"… */
export async function generateUniqueHandle(displayName: string): Promise<string> {
  const base = slugify(displayName);
  if (!(await prisma.user.findUnique({ where: { handle: base } }))) return base;
  let n = 2;
  while (true) {
    const candidate = `${base}${n}`;
    if (!(await prisma.user.findUnique({ where: { handle: candidate } }))) return candidate;
    n++;
  }
}

/**
 * A password hash that no password matches. The column can't be null
 * (ADR 0002), so Accounts made without a password get this; setting one
 * through the reset flow replaces it.
 */
export function unusablePasswordHash(): string {
  return `!${crypto.randomBytes(16).toString("hex")}`;
}

/** Whether a stored hash can match any password at all. */
export function isUsablePasswordHash(hash: string): boolean {
  return hash.startsWith("$2");
}

/** Whether a failed create lost a race for a unique handle, so is worth one more try. */
export function isUniqueClash(err: unknown): boolean {
  return (err as { code?: string } | null)?.code === "P2002";
}
