// Guests (#60, ADR 0003): Accounts with no email, kept on one device.
//
// The email column can't be null, so each Guest gets a placeholder address
// in the reserved .invalid domain, which no mail server delivers to. The
// device keeps a secret in a long-lived, http-only cookie; when the session
// ends, the app signs the Guest back in with it.

import crypto from "crypto";
import { sha256Hex } from "@/lib/hash";

/** The cookie that holds a Guest's device secret. */
export const GUEST_COOKIE = "vector_guest";

/** Browsers keep a cookie for at most 400 days. */
export const GUEST_COOKIE_MAX_AGE_S = 400 * 24 * 60 * 60;

export const guestCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: GUEST_COOKIE_MAX_AGE_S,
};

/** A new Guest's placeholder address: unique, and never delivered. */
export function guestPlaceholderEmail(): string {
  return `guest-${crypto.randomBytes(12).toString("hex")}@guest.invalid`;
}

/**
 * Whether an address can never receive email: a Guest's placeholder, or any
 * other .invalid address (Refresh dev scrubs emails to those too).
 */
export function isUndeliverableEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(".invalid");
}

/** A new device secret, and the hash that's stored. */
export function newDeviceSecret(): { secret: string; hash: string } {
  const secret = crypto.randomBytes(32).toString("base64url");
  return { secret, hash: deviceSecretHash(secret) };
}

export function deviceSecretHash(secret: string): string {
  return sha256Hex(secret);
}

/** A Guest is an Account marked as one; it stops being one when an email is added. */
export function isGuest(account: { guestSince: Date | null }): boolean {
  return Boolean(account.guestSince);
}

/** The device secret in a Cookie header, if there is one. */
export function guestSecretFromCookieHeader(header: string | undefined | null): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === GUEST_COOKIE) return decodeURIComponent(rest.join("=")) || null;
  }
  return null;
}
