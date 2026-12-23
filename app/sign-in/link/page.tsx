"use client";

// The link in the sign-in email (#55). The token is after the # in the link,
// so it never reaches a server. Opening the page uses nothing: a work email's
// link scanner can open it safely. Only pressing Sign in sends the token.

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { forgetGuestOnThisDevice, pathAfterSignIn } from "@/lib/after-sign-in";

export default function SignInLinkPage() {
  const router = useRouter();
  // undefined until the page has read the link; "" when the link has no token.
  const [token, setToken] = useState<string | undefined>(undefined);
  const [refused, setRefused] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fromLink = decodeURIComponent(window.location.hash.slice(1));
    // Out of the address bar, so it isn't left in the history or shared by mistake.
    window.history.replaceState(null, "", window.location.pathname);
    setToken(fromLink);
  }, []);

  async function signInWithLink() {
    if (!token) return;
    setLoading(true);
    try {
      const result = await signIn("email-link", { token, redirect: false });
      if (!result || result.error) {
        setRefused(true);
        return;
      }
      await forgetGuestOnThisDevice();
      router.push(pathAfterSignIn(null));
      router.refresh();
    } catch {
      setRefused(true);
    } finally {
      setLoading(false);
    }
  }

  const failed = refused || token === "";

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-4">
        <h1 className="text-2xl font-semibold">Sign in to Vector</h1>

        {failed ? (
          <>
            <p className="text-base text-zinc-400">
              This link has expired or was already used. Each link works once, for 15 minutes.
            </p>
            <Link
              href="/sign-in"
              className="block w-full bg-zinc-100 text-zinc-900 rounded-lg px-4 py-3 text-base font-medium text-center"
            >
              Email me a new code
            </Link>
          </>
        ) : (
          token !== undefined && (
            <button
              type="button"
              onClick={signInWithLink}
              disabled={loading}
              className="w-full bg-zinc-100 text-zinc-900 rounded-lg px-4 py-3 text-base font-medium disabled:opacity-50"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          )
        )}
      </div>
    </div>
  );
}
