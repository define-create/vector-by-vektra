"use client";

// Creating an Account (#56) is the emailed-code flow: an email with no
// Account gets one when its code is used, already verified, with no password.

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import EmailCodeSignIn from "@/components/auth/EmailCodeSignIn";
import { forgetGuestOnThisDevice, pathAfterSignIn } from "@/lib/after-sign-in";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get("inviteToken");

  useEffect(() => {
    if (inviteToken) localStorage.setItem("pendingInviteToken", inviteToken);
  }, [inviteToken]);

  async function signedIn() {
    await forgetGuestOnThisDevice();
    router.push(pathAfterSignIn(null));
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold mb-1">Create account</h1>
        <p className="text-base text-zinc-500 mb-6">Every match tells a story. Yours, quantified.</p>

        {inviteToken && (
          <div className="mb-5 rounded-card border border-emerald-400/20 bg-emerald-400/5 px-4 py-3 flex items-start gap-2.5">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 flex-shrink-0 mt-1" />
            <p className="text-sm text-emerald-300 leading-relaxed">
              Invite detected — your stats will be linked once you&apos;re in.
            </p>
          </div>
        )}

        <EmailCodeSignIn onSignedIn={signedIn} />

        <p className="mt-6 text-sm text-zinc-500 text-center">
          Already have an account?{" "}
          <Link href="/sign-in" className="text-zinc-300 hover:text-white">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}
