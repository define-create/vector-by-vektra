"use client";

import { SessionProvider } from "next-auth/react";

// The session's Admin hint is read again once it's 5 minutes old (#77), but
// only a session fetch from the browser can save the fresh one in the cookie.
// Fetching every 4 minutes keeps it fresh, so pages don't each read it again.
const SESSION_REFETCH_SECONDS = 4 * 60;

export function Providers({ children }: { children: React.ReactNode }) {
  return <SessionProvider refetchInterval={SESSION_REFETCH_SECONDS}>{children}</SessionProvider>;
}
