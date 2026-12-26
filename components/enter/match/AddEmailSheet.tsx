"use client";

// A Guest adds an email (#63): the email, then the 6-digit code it was sent.
// It's a sheet over the screen, so whatever was there stays as it was. Once
// the code checks out, the phone signs in to the Account the email now
// belongs to (the Guest's own, or one that already had that email).

import { useState } from "react";
import { signIn } from "next-auth/react";
import CodeBoxes, { emptyCode } from "@/components/auth/CodeBoxes";
import Sheet from "./Sheet";
import { errorBox, primaryButton, searchBox, smallText, textLink } from "./ui";

const codeBox =
  "h-14 w-12 rounded-xl border-2 border-(--em-line) bg-(--em-bg) text-center text-2xl font-semibold text-(--em-ink) outline-none focus:border-(--em-act) disabled:opacity-50";

const SOMETHING_WRONG = "Something went wrong. Please try again.";

interface Props {
  /** The sheet's title; "Add your email" unless it's asked for something, as Feedback (#103). */
  title?: string;
  onClose: () => void;
  /** Called once the email is added; signedIn says whether the phone is now signed in with it. */
  onAdded?: (signedIn: boolean) => void;
}

export default function AddEmailSheet({ title = "Add your email", onClose, onAdded }: Props) {
  const [email, setEmail] = useState("");
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [digits, setDigits] = useState<string[]>(emptyCode);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  async function askForCode(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/account/email/code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (res.status === 429) {
        setError("Too many tries. Wait a minute and try again.");
        return;
      }
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? SOMETHING_WRONG);
        return;
      }
      setDigits(emptyCode());
      setCodeSentTo(email.trim());
    } catch {
      setError(SOMETHING_WRONG);
    } finally {
      setBusy(false);
    }
  }

  async function checkCode(code: string) {
    if (!codeSentTo) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/account/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: codeSentTo, code }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string; signInToken?: string };
      if (!res.ok || !data.signInToken) {
        setDigits(emptyCode());
        setError(data.error ?? SOMETHING_WRONG);
        return;
      }
      const result = await signIn("email-link", { token: data.signInToken, redirect: false });
      const signedIn = Boolean(result && !result.error);
      setDone(
        signedIn
          ? (data.message ?? "Your email is added.")
          : `${data.message ?? "Your email is added."} Sign in with your email to carry on.`,
      );
      onAdded?.(signedIn);
    } catch {
      setError(SOMETHING_WRONG);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Sheet title={title} closeLabel={null} onClose={onClose}>
        <p className="text-[17px] font-semibold">{done}</p>
        <button type="button" className={primaryButton} onClick={onClose}>
          Done
        </button>
      </Sheet>
    );
  }

  return (
    <Sheet title={title} onClose={onClose}>
      {codeSentTo ? (
        <>
          <p className={smallText}>
            We sent a 6-digit code to <b className="text-(--em-ink)">{codeSentTo}</b>. Type it here.
          </p>
          <CodeBoxes digits={digits} onChange={setDigits} onComplete={checkCode} disabled={busy} boxClassName={codeBox} />
          {error && (
            <p role="alert" className={errorBox}>
              {error}
            </p>
          )}
          <div className="flex justify-between text-[15px]">
            <button type="button" className={textLink} onClick={() => askForCode()} disabled={busy}>
              Send a new code
            </button>
            <button
              type="button"
              className={textLink}
              onClick={() => {
                setCodeSentTo(null);
                setError(null);
              }}
            >
              Use a different email
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={askForCode} className="grid gap-2.5">
          <p className={smallText}>
            Keep your Account if you lose your phone, and use it on any other. We&apos;ll email you a 6-digit code.
          </p>
          <input
            type="email"
            aria-label="Email"
            placeholder="Email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={searchBox}
          />
          {error && (
            <p role="alert" className={errorBox}>
              {error}
            </p>
          )}
          <button type="submit" className={primaryButton} disabled={busy}>
            {busy ? "Sending…" : "Email me a code"}
          </button>
        </form>
      )}
    </Sheet>
  );
}
