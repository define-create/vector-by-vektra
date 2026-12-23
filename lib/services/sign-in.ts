// The sign-in service (#54): the one place that decides whether someone may
// sign in, by an emailed code or by a password. The auth configuration
// (lib/auth.ts) only wires these in, so this is what the tests drive.

import crypto from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import type { EmailCodePurpose } from "@/app/generated/prisma/client";

/** Who signed in, as the session needs them. */
export interface SignedIn {
  id: string;
  email: string;
  name: string;
  role: string;
}

/** A code and its link stop working this long after they're sent. */
export const CODE_LIFETIME_MS = 15 * 60_000;

/** The fifth wrong code ends the record. */
export const MAX_WRONG_TRIES = 5;

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hash(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/** The code is hashed with its email, so the same code for two emails differs. */
function codeHash(email: string, code: string): string {
  return hash(`${email}:${code}`);
}

function sameHash(a: string, b: string): boolean {
  return a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

function signedIn(user: { id: string; email: string; displayName: string; role: string }): SignedIn {
  return { id: user.id, email: user.email, name: user.displayName, role: user.role };
}

/**
 * Makes a new code for this email and purpose, ending any earlier one that's
 * still live, and returns the code to email. Doesn't check that an Account
 * exists: the caller decides whether to send it.
 */
export async function issueEmailCode(
  rawEmail: string,
  purpose: EmailCodePurpose,
): Promise<{ code: string }> {
  const email = normaliseEmail(rawEmail);
  const now = new Date();
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");

  await prisma.emailCode.updateMany({
    where: { email, purpose, usedAt: null },
    data: { usedAt: now },
  });
  await prisma.emailCode.create({
    data: {
      email,
      purpose,
      codeHash: codeHash(email, code),
      expiresAt: new Date(now.getTime() + CODE_LIFETIME_MS),
    },
  });

  return { code };
}

/**
 * Uses up the live code for this email and purpose if `code` is right.
 * Every try counts against the record, and it allows MAX_WRONG_TRIES: the
 * try is counted before the code is compared, so guesses sent all at once
 * get no more. Returns whether the code was right.
 */
async function consumeCode(email: string, purpose: EmailCodePurpose, code: string): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false;
  const now = new Date();

  const record = await prisma.emailCode.findFirst({
    where: { email, purpose, usedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: "desc" },
  });
  if (!record) return false;

  // Count the try first, and only while tries are left.
  const claimed = await prisma.emailCode.updateMany({
    where: { id: record.id, usedAt: null, wrongTries: { lt: MAX_WRONG_TRIES } },
    data: { wrongTries: { increment: 1 } },
  });
  if (claimed.count === 0) return false;

  if (!sameHash(record.codeHash, codeHash(email, code))) {
    // The last try also ends the record.
    await prisma.emailCode.updateMany({
      where: { id: record.id, usedAt: null, wrongTries: { gte: MAX_WRONG_TRIES } },
      data: { usedAt: now },
    });
    return false;
  }

  // Only one request can use it, even if two arrive together.
  const { count } = await prisma.emailCode.updateMany({
    where: { id: record.id, usedAt: null },
    data: { usedAt: now },
  });
  return count === 1;
}

/**
 * Signs in by an emailed code: the Account with that email, if the code is
 * right. Signing in this way proves the email, so it's marked verified.
 */
export async function checkEmailCode(rawEmail: string, code: string): Promise<SignedIn | null> {
  const email = normaliseEmail(rawEmail);
  if (!(await consumeCode(email, "sign_in", code.trim()))) return null;

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    orderBy: { createdAt: "asc" },
  });
  if (!user) return null;

  if (!user.emailVerifiedAt) {
    await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
  }
  return signedIn(user);
}

/** Signs in by password, exactly as before codes existed. */
export async function checkPassword(email: string, password: string): Promise<SignedIn | null> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return null;
  if (!(await bcrypt.compare(password, user.passwordHash))) return null;
  return signedIn(user);
}
