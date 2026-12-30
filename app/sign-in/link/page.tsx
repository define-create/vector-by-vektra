"use client";

// The link in the sign-in email (#55). The token is after the # in the link,
// so it never reaches a server. Opening the page uses nothing: a work email's
// link scanner can open it safely. Only pressing Sign in sends the token.

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { forgetGuestOnThisDevice, pathAfterSignIn } from "@/lib/after-sign-in";
import { Button, ButtonLink } from "@/components/Button";
import { SignedOutPage } from "@/components/SignedOutPage";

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

  // Link expired (#127): the page says so in its title, with no Back, as there's no step before it.
  if (refused || token === "") {
    return (
      <SignedOutPage
        title="This link doesn't work any more"
        line="It has expired or was already used. Each link works once, for 15 minutes."
      >
        <ButtonLink kind="main" full href="/sign-in">
          Email me a new code
        </ButtonLink>
      </SignedOutPage>
    );
  }

  return (
    <SignedOutPage title="Sign in to Vector">
      {token !== undefined && (
        <Button kind="main" full onClick={signInWithLink} disabled={loading}>
          {loading ? "Signing in…" : "Sign in"}
        </Button>
      )}
    </SignedOutPage>
  );
}
