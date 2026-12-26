"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import EmailCodeSignIn from "@/components/auth/EmailCodeSignIn";
import { forgetGuestOnThisDevice, pathAfterSignIn } from "@/lib/after-sign-in";

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const verified = searchParams.get("verified") === "true";
  const reset = searchParams.get("reset") === "true";
  const errorParam = searchParams.get("error");
  const next = searchParams.get("next");

  // Persist invite token from URL so post-login redirect picks it up
  const inviteTokenParam = searchParams.get("inviteToken");
  if (inviteTokenParam && typeof window !== "undefined") {
    localStorage.setItem("pendingInviteToken", inviteTokenParam);
  }

  // Sign in offers only the emailed code (#97). Password sign-in still works
  // behind the scenes for anyone mid-change, until it is removed.
  async function signedIn() {
    await forgetGuestOnThisDevice();
    router.push(pathAfterSignIn(next));
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <Link href="/start" className="text-sm text-zinc-400 hover:text-zinc-200">
          ‹ Back
        </Link>
        <h1 className="mt-3 text-2xl font-semibold mb-2">Sign in</h1>

        {verified && (
          <div className="mb-4 bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-3 text-base text-green-400">
            Email verified. You can now sign in.
          </div>
        )}

        {reset && (
          <div className="mb-4 bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-3 text-base text-green-400">
            Password updated. You can now sign in.
          </div>
        )}

        {(errorParam === "InvalidToken" || errorParam === "InvalidOrExpiredToken") && (
          <div className="mb-4 bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-3 text-base text-red-400">
            That verification link has expired. Sign in with a code to verify your email.
          </div>
        )}

        <p className="mb-6 text-base text-zinc-400">
          We&apos;ll email you a 6-digit code. No password to remember.
        </p>

        <EmailCodeSignIn onSignedIn={signedIn} />

        <p className="mt-8 text-sm text-zinc-400 text-center">
          New here?{" "}
          <Link href="/start" className="font-medium text-zinc-300 hover:text-white">
            Start tracking
          </Link>
        </p>
      </div>
    </div>
  );
}

// useSearchParams requires Suspense boundary in Next.js App Router
export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}
