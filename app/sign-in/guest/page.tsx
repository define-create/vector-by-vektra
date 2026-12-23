"use client";

// A Guest whose session ended comes here from the proxy (#60). Its device's
// cookie signs it back in, without asking anything, and it goes back to the
// page it was opening. A Guest that can't sign in any more (retired, or its
// email added elsewhere) is forgotten on this device.

import { Suspense, useEffect, useRef } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { forgetGuestOnThisDevice, safeNextPath } from "@/lib/after-sign-in";

function GuestReturn() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const result = await signIn("guest", { redirect: false }).catch(() => null);
      if (result && !result.error) {
        router.replace(safeNextPath(next) ?? "/command");
        router.refresh();
        return;
      }
      await forgetGuestOnThisDevice();
      router.replace("/sign-in");
    })();
  }, [router, next]);

  return <div className="min-h-screen" aria-busy="true" />;
}

export default function GuestReturnPage() {
  return (
    <Suspense>
      <GuestReturn />
    </Suspense>
  );
}
