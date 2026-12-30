"use client";

// Signing in or up with an emailed code (#54, #56): an email, then six code
// boxes. An email with no Account gets one when its code is used, so signing
// up is the same flow. The email also carries a link (#55).

import { useState } from "react";
import { signIn } from "next-auth/react";
import CodeBoxes, { emptyCode } from "@/components/auth/CodeBoxes";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { Notice } from "@/components/Notice";

interface Props {
  /** Called once the code has signed someone in. */
  onSignedIn: () => void;
  /** Ask for a code for this email only, without asking for it. */
  fixedEmail?: string;
}

export default function EmailCodeSignIn({ onSignedIn, fixedEmail }: Props) {
  const [email, setEmail] = useState(fixedEmail ?? "");
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [digits, setDigits] = useState<string[]>(emptyCode);
  const [error, setError] = useState<string | null>(null);
  /** A wrong code: shown on the code's boxes, unlike anything else that goes wrong. */
  const [wrongCode, setWrongCode] = useState(false);
  const [loading, setLoading] = useState(false);

  async function askForCode(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    setWrongCode(false);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/email-code", {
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
        setError(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      setDigits(emptyCode());
      setCodeSentTo(email);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function signInWithCode(code: string) {
    if (!codeSentTo) return;
    setError(null);
    setWrongCode(false);
    setLoading(true);
    try {
      const result = await signIn("email-code", { email: codeSentTo, code, redirect: false });
      if (!result || result.error) {
        setDigits(emptyCode());
        setError("That code didn't work. Check it, or send a new one.");
        setWrongCode(true);
        return;
      }
      onSignedIn();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (codeSentTo) {
    return (
      <div className="space-y-4">
        <div className="text-base text-zinc-300">
          <p className="font-medium">Check your email</p>
          <p className="text-sm text-zinc-500 mt-1">
            We sent a 6-digit code to <span className="text-zinc-300">{codeSentTo}</span>.
          </p>
        </div>
        <CodeBoxes
          digits={digits}
          onChange={(next) => {
            setDigits(next);
            if (wrongCode) {
              setWrongCode(false);
              setError(null);
            }
          }}
          onComplete={signInWithCode}
          disabled={loading}
          problem={wrongCode ? error : null}
        />
        {error && !wrongCode && (
          <Notice kind="error" title="Couldn't sign you in" onClose={() => setError(null)}>
            {error}
          </Notice>
        )}
        <div className="flex justify-between">
          <Button kind="quiet" small onClick={() => askForCode()} disabled={loading}>
            Send a new code
          </Button>
          {!fixedEmail && (
            <Button
              kind="quiet"
              small
              onClick={() => {
                setCodeSentTo(null);
                setError(null);
                setWrongCode(false);
              }}
            >
              Use a different email
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={askForCode} className="space-y-3">
      {fixedEmail ? (
        error && (
          <Notice kind="error" title="Couldn't send the code" onClose={() => setError(null)}>
            {error}
          </Notice>
        )
      ) : (
        <Field
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          problem={error}
        />
      )}
      <Button kind="main" full type="submit" disabled={loading} className="mt-1">
        {loading ? "Sending…" : "Email me a code"}
      </Button>
    </form>
  );
}
