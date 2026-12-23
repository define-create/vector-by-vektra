"use client";

// Signing in or up with an emailed code (#54, #56): an email, then six code
// boxes. An email with no Account gets one when its code is used, so signing
// up is the same flow. The email also carries a link (#55).

import { useState } from "react";
import { signIn } from "next-auth/react";
import CodeBoxes, { emptyCode } from "@/components/auth/CodeBoxes";

interface Props {
  /** Called once the code has signed someone in. */
  onSignedIn: () => void;
  /** Ask for a code for this email only, without asking for it. */
  fixedEmail?: string;
  /** Shown under the email box, before a code is sent. */
  children?: React.ReactNode;
}

const inputClass =
  "w-full bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-3 text-base outline-none focus:border-zinc-600 placeholder:text-zinc-600";

export default function EmailCodeSignIn({ onSignedIn, fixedEmail, children }: Props) {
  const [email, setEmail] = useState(fixedEmail ?? "");
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [digits, setDigits] = useState<string[]>(emptyCode);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function askForCode(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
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
    setLoading(true);
    try {
      const result = await signIn("email-code", { email: codeSentTo, code, redirect: false });
      if (!result || result.error) {
        setDigits(emptyCode());
        setError("That code didn't work. Check it, or send a new one.");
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
        <CodeBoxes digits={digits} onChange={setDigits} onComplete={signInWithCode} disabled={loading} />
        {error && <p className="text-red-400 text-sm">{error}</p>}
        <div className="flex justify-between text-sm">
          <button
            type="button"
            onClick={() => askForCode()}
            disabled={loading}
            className="text-zinc-400 hover:text-zinc-200 disabled:opacity-50"
          >
            Send a new code
          </button>
          {!fixedEmail && (
            <button
              type="button"
              onClick={() => {
                setCodeSentTo(null);
                setError(null);
              }}
              className="text-zinc-500 hover:text-zinc-300"
            >
              Use a different email
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={askForCode} className="space-y-3">
      {!fixedEmail && (
        <input
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          className={inputClass}
        />
      )}
      {error && <p className="text-red-400 text-sm">{error}</p>}
      <button
        type="submit"
        disabled={loading}
        className="w-full bg-zinc-100 text-zinc-900 rounded-lg px-4 py-3 text-base font-medium disabled:opacity-50 mt-1"
      >
        {loading ? "Sending…" : "Email me a code"}
      </button>
      {children}
    </form>
  );
}
