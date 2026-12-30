"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CodeForm, EmailForm, useEmailCode } from "@/components/auth/EmailCodeSignIn";
import { ButtonLink } from "@/components/Button";
import { Notice } from "@/components/Notice";
import { SignedOutPage } from "@/components/SignedOutPage";
import { forgetGuestOnThisDevice, pathAfterSignIn } from "@/lib/after-sign-in";

/**
 * Sign in (#97, #127): the email, then Check your email with the code's six boxes, each step a
 * page in the signed-out layout. Sign in offers only the emailed code; the password method stays
 * in next-auth, unused by any screen, until #98 removes it.
 */
function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next");

  // Persist invite token from URL so post-login redirect picks it up
  const inviteTokenParam = searchParams.get("inviteToken");
  if (inviteTokenParam && typeof window !== "undefined") {
    localStorage.setItem("pendingInviteToken", inviteTokenParam);
  }

  const flow = useEmailCode({
    onSignedIn: async () => {
      await forgetGuestOnThisDevice();
      router.push(pathAfterSignIn(next));
      router.refresh();
    },
  });

  if (flow.codeSentTo) {
    return (
      <SignedOutPage
        back={flow.backToEmail}
        title="Check your email"
        line={
          <>
            We sent a 6-digit code to <span className="font-semibold text-ink">{flow.codeSentTo}</span>.
          </>
        }
      >
        <CodeForm flow={flow} canChangeEmail />
      </SignedOutPage>
    );
  }

  return (
    <SignedOutPage
      back="/start"
      title="Sign in"
      line="We'll email you a 6-digit code. No password to remember."
      bottom={
        <p className="flex items-center justify-center gap-1 text-small text-meta">
          New here?
          <ButtonLink kind="quiet" small href="/start">
            Start tracking
          </ButtonLink>
        </p>
      }
    >
      <ArrivalNotice />
      <EmailForm flow={flow} />
    </SignedOutPage>
  );
}

/** What the step before Sign in has to say, such as "Email verified": a notice above the form, until closed. */
function ArrivalNotice() {
  const searchParams = useSearchParams();
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  const close = () => setClosed(true);

  if (searchParams.get("verified") === "true") {
    return (
      <Notice kind="done" title="Email verified" onClose={close}>
        You can now sign in.
      </Notice>
    );
  }
  if (searchParams.get("reset") === "true") {
    return (
      <Notice kind="done" title="Password updated" onClose={close}>
        You can now sign in.
      </Notice>
    );
  }
  const error = searchParams.get("error");
  if (error === "InvalidToken" || error === "InvalidOrExpiredToken") {
    return (
      <Notice kind="error" title="That verification link has expired" onClose={close}>
        Sign in with a code to verify your email.
      </Notice>
    );
  }
  return null;
}

// useSearchParams requires Suspense boundary in Next.js App Router
export default function SignInPage() {
  return (
    <Suspense>
      <SignInForm />
    </Suspense>
  );
}
