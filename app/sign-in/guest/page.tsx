"use client";

// A Guest whose session ended comes here from the proxy (#60). Its device's
// cookie signs it back in, without asking anything, and it goes back to the
// page it was opening. Only a Guest the server definitely refuses (retired,
// or its email added elsewhere) is forgotten on this device: a failure that
// may pass (offline, too many tries, a server error) keeps it, and offers to
// try again, because a forgotten Guest can never sign back in.

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { forgetGuestOnThisDevice, HOME, safeNextPath, START_AFTER_GUEST } from "@/lib/after-sign-in";
import { Button } from "@/components/Button";
import { Notice } from "@/components/Notice";

/** Pages a newcomer can use signed out: an Invite (#67) or a Club's join link. */
const OPEN_TO_NEWCOMERS = /^\/(invite|join)\//;

/** What next-auth answers when the guest method itself said no. */
const REFUSED = "CredentialsSignin";

/** Tries the device's cookie: "in", "refused" for good, or "failed" for now. */
async function tryGuestSignIn(): Promise<"in" | "refused" | "failed"> {
  const result = await signIn("guest", { redirect: false }).catch(() => null);
  if (result && !result.error) return "in";
  return result?.error === REFUSED ? "refused" : "failed";
}

function GuestReturn() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const started = useRef(false);
  const [failed, setFailed] = useState(false);

  const settle = useCallback(
    async (outcome: "in" | "refused" | "failed") => {
      if (outcome === "in") {
        router.replace(safeNextPath(next) ?? HOME);
        router.refresh();
      } else if (outcome === "refused") {
        await forgetGuestOnThisDevice();
        const back = safeNextPath(next);
        router.replace(back && OPEN_TO_NEWCOMERS.test(back) ? back : START_AFTER_GUEST);
      } else {
        setFailed(true);
      }
    },
    [router, next],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    tryGuestSignIn().then(settle);
  }, [settle]);

  if (!failed) return <div className="min-h-screen" aria-busy="true" />;

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm space-y-4">
        <Notice kind="error" title="Couldn't sign you back in" stays>
          Something went wrong just now. Try again in a moment.
        </Notice>
        <Button
          kind="main"
          full
          onClick={() => {
            setFailed(false);
            tryGuestSignIn().then(settle);
          }}
        >
          Try again
        </Button>
      </div>
    </div>
  );
}

export default function GuestReturnPage() {
  return (
    <Suspense>
      <GuestReturn />
    </Suspense>
  );
}
