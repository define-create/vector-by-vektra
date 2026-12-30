"use client";

// Creating an Account (#56) is the emailed-code flow: an email with no
// Account gets one when its code is used, already verified, with no password.

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import EmailCodeSignIn from "@/components/auth/EmailCodeSignIn";
import { Notice } from "@/components/Notice";
import { forgetGuestOnThisDevice, pathAfterSignIn } from "@/lib/after-sign-in";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get("inviteToken");
  const [inviteNoticeClosed, setInviteNoticeClosed] = useState(false);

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
        <p className="text-body text-meta mb-6">Every match tells a story. Yours, quantified.</p>

        {inviteToken && !inviteNoticeClosed && (
          <Notice kind="info" title="Invite found" onClose={() => setInviteNoticeClosed(true)} className="mb-5">
            Your stats will be linked once you&apos;re in.
          </Notice>
        )}

        <EmailCodeSignIn onSignedIn={signedIn} />

        <p className="mt-6 text-small text-meta text-center">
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
