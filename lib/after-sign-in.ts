// Where someone goes once they've signed in (#54–#60): a pending Invite first,
// then the page they came from, then Home.

/** Only a path on this site, so a link can't send someone elsewhere. */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}

export function pathAfterSignIn(next: string | null | undefined): string {
  if (typeof window !== "undefined") {
    const pending = localStorage.getItem("pendingInviteToken");
    if (pending) return `/invite/${pending}`;
  }
  return safeNextPath(next) ?? "/command";
}

/**
 * Signing in to an Account with an email ends this device's Guest, so the
 * Guest can't silently sign back in later in its place (#60).
 */
export async function forgetGuestOnThisDevice(): Promise<void> {
  try {
    await fetch("/api/auth/guest", { method: "DELETE" });
  } catch {
    /* nothing to forget, or offline: the next sign-in tries again */
  }
}
