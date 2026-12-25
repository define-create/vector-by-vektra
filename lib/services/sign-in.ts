// The sign-in service (#54, #55, #56, #60): the one place that decides whether
// someone may sign in, by an emailed code or link, by a Guest's device secret,
// or by a password. The auth configuration (lib/auth.ts) only wires these in,
// so this is what the tests drive.

import crypto from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import type { EmailCodePurpose } from "@/app/generated/prisma/client";
import { deviceSecretHash, isGuest, isUndeliverableEmail } from "@/lib/guests";
import { sha256Hex } from "@/lib/hash";
import { actsAsAdminOf, openClubIdOf } from "@/lib/services/open-club";
import { generateUniqueHandle, isUniqueClash, isUsablePasswordHash, unusablePasswordHash } from "@/lib/services/new-accounts";

/** Who signed in, as the session needs them. */
export interface SignedIn {
  id: string;
  /** Null for a Guest: its placeholder address is never shown. */
  email: string | null;
  name: string;
  /**
   * "admin" for an Admin of the open Club or the Vector Team (#77, #78).
   * Only a hint, for the Admin link and the proxy's first check: every Admin
   * screen and route checks the Club's roles itself.
   */
  role: "admin" | "user";
  guest: boolean;
  /** The Account was made just now, by this sign-in (#56). */
  isNew: boolean;
}

/** The session's Admin hint: an Admin of the open Club, or the Vector Team (#78). */
export async function roleHint(userId: string): Promise<"admin" | "user"> {
  return (await actsAsAdminOf(prisma, userId, await openClubIdOf(prisma, userId))) ? "admin" : "user";
}

/** How long a session keeps its Admin hint before reading the Club's roles again. */
const ROLE_HINT_LIFETIME_MS = 5 * 60_000;

/**
 * The session's Admin hint, read again once it's 5 minutes old, so someone
 * given or losing Admin sees the Admin link change without signing in again.
 * A session from before has no time on it and is read at once, and so is one
 * whose Account just switched Clubs (`force`, #78).
 */
export async function refreshRoleHint<T extends { id: string; role: string; roleCheckedAt?: number }>(
  token: T,
  now: Date,
  { force = false }: { force?: boolean } = {},
): Promise<T> {
  const fresh = token.roleCheckedAt !== undefined && now.getTime() - token.roleCheckedAt < ROLE_HINT_LIFETIME_MS;
  if (fresh && !force) return token;
  return { ...token, role: await roleHint(token.id), roleCheckedAt: now.getTime() };
}

/** A code and its link stop working this long after they're sent. */
export const CODE_LIFETIME_MS = 15 * 60_000;

/** The fifth wrong code ends the record. */
export const MAX_WRONG_TRIES = 5;

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

const hash = sha256Hex;

/** The code is hashed with its email, so the same code for two emails differs. */
function codeHash(email: string, code: string): string {
  return hash(`${email}:${code}`);
}

function sameHash(a: string, b: string): boolean {
  return a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

interface AccountRow {
  id: string;
  email: string;
  displayName: string;
  guestSince: Date | null;
}

async function signedIn(user: AccountRow, isNew = false): Promise<SignedIn> {
  const guest = isGuest(user);
  return {
    id: user.id,
    email: guest ? null : user.email,
    name: user.displayName,
    role: await roleHint(user.id),
    guest,
    isNew,
  };
}

/**
 * Makes a new code and link token for this email and purpose, ending any
 * earlier ones still live, and returns both to email. Only their hashes are
 * kept. Doesn't check that an Account
 * exists: the caller decides whether to send it.
 */
export async function issueEmailCode(
  rawEmail: string,
  purpose: EmailCodePurpose,
): Promise<{ code: string; token: string }> {
  const email = normaliseEmail(rawEmail);
  const now = new Date();
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  const token = crypto.randomBytes(32).toString("base64url");

  await prisma.emailCode.updateMany({
    where: { email, purpose, usedAt: null },
    data: { usedAt: now },
  });
  await prisma.emailCode.create({
    data: {
      email,
      purpose,
      codeHash: codeHash(email, code),
      tokenHash: hash(token),
      expiresAt: new Date(now.getTime() + CODE_LIFETIME_MS),
    },
  });

  return { code, token };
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
 * Uses up the live record whose link token this is. The link and the code are
 * one record, so using either ends both. Returns the record's email.
 */
async function consumeToken(token: string, purpose: EmailCodePurpose): Promise<string | null> {
  if (!token) return null;
  const now = new Date();

  const record = await prisma.emailCode.findFirst({
    where: { tokenHash: hash(token), purpose, usedAt: null, expiresAt: { gt: now } },
  });
  if (!record) return null;

  // Only one request can use it, even if two arrive together.
  const { count } = await prisma.emailCode.updateMany({
    where: { id: record.id, usedAt: null },
    data: { usedAt: now },
  });
  return count === 1 ? record.email : null;
}

/**
 * The Account for an email that a code or link has just proved, made now if
 * there's none (#56). Proving the email verifies it. A new Account has the
 * email's first part as its name and handle, as registration does, and no
 * password until one is set through the reset flow. A Guest or retired
 * Account can't be signed in to this way.
 */
async function accountForProvenEmail(email: string): Promise<SignedIn | null> {
  if (isUndeliverableEmail(email)) return null;

  for (let attempt = 0; attempt < 3; attempt++) {
    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      orderBy: { createdAt: "asc" },
    });
    if (user) {
      if (isGuest(user) || user.retiredAt) return null;
      if (!user.emailVerifiedAt) {
        await prisma.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
      }
      return signedIn(user);
    }

    const displayName = email.split("@")[0];
    try {
      const created = await prisma.user.create({
        data: {
          email,
          displayName,
          handle: await generateUniqueHandle(displayName),
          passwordHash: unusablePasswordHash(),
          emailVerifiedAt: new Date(),
        },
      });
      return signedIn(created, true);
    } catch (err) {
      // Someone took the handle (or made this Account) a moment ago: look again.
      if (!isUniqueClash(err)) throw err;
    }
  }
  return null;
}

/** Signs in by an emailed code, making the Account if the email has none. */
export async function checkEmailCode(rawEmail: string, code: string): Promise<SignedIn | null> {
  const email = normaliseEmail(rawEmail);
  if (!(await consumeCode(email, "sign_in", code.trim()))) return null;
  return accountForProvenEmail(email);
}

/**
 * Uses up a code sent to add this email to a Guest (#63). It only proves the
 * email: the add-email service decides what happens next. A code sent to sign
 * in can't be used here, nor this one to sign in.
 */
export async function proveEmailToAdd(rawEmail: string, code: string): Promise<boolean> {
  return consumeCode(normaliseEmail(rawEmail), "add_email", code.trim());
}

/** Signs in by the link in the email (#55), as the code would. */
export async function checkEmailLink(token: string): Promise<SignedIn | null> {
  const email = await consumeToken(token.trim(), "sign_in");
  return email ? accountForProvenEmail(email) : null;
}

/**
 * Signs a Guest back in by the secret its device keeps (#60). A Guest that
 * has become an ordinary Account, or has been retired, can't be.
 */
export async function checkGuestSecret(secret: string): Promise<SignedIn | null> {
  if (!secret) return null;
  const user = await prisma.user.findFirst({
    where: { deviceSecretHash: deviceSecretHash(secret), guestSince: { not: null }, retiredAt: null },
  });
  return user ? signedIn(user) : null;
}

/** Signs in by password, as before codes existed; only an Account that has one. */
export async function checkPassword(email: string, password: string): Promise<SignedIn | null> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || isGuest(user) || user.retiredAt) return null;
  if (!isUsablePasswordHash(user.passwordHash)) return null;
  if (!(await bcrypt.compare(password, user.passwordHash))) return null;
  return signedIn(user);
}
