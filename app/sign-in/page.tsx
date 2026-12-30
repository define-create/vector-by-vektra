"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import EmailCodeSignIn from "@/components/auth/EmailCodeSignIn";
import { Notice } from "@/components/Notice";
import { forgetGuestOnThisDevice, pathAfterSignIn } from "@/lib/after-sign-in";

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const verified = searchParams.get("verified") === "true";
  const reset = searchParams.get("reset") === "true";
  const errorParam = searchParams.get("error");
  const next = searchParams.get("next");
  const [noticeClosed, setNoticeClosed] = useState(false);
  const closeNotice = () => setNoticeClosed(true);

  // Persist invite token from URL so post-login redirect picks it up
  const inviteTokenParam = searchParams.get("inviteToken");
  if (inviteTokenParam && typeof window !== "undefined") {
    localStorage.setItem("pendingInviteToken", inviteTokenParam);
  }

  // Sign in offers only the emailed code (#97). The password method stays in
  // next-auth, unused by any screen, until #98 removes it.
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

        {verified && !noticeClosed && (
          <Notice kind="done" title="Email verified" onClose={closeNotice} className="mb-4">
            You can now sign in.
          </Notice>
        )}

        {reset && !noticeClosed && (
          <Notice kind="done" title="Password updated" onClose={closeNotice} className="mb-4">
            You can now sign in.
          </Notice>
        )}

        {(errorParam === "InvalidToken" || errorParam === "InvalidOrExpiredToken") && !noticeClosed && (
          <Notice kind="error" title="That verification link has expired" onClose={closeNotice} className="mb-4">
            Sign in with a code to verify your email.
          </Notice>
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
