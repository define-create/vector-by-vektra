"use client";

import { Suspense, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import CodeBoxes, { emptyCode } from "@/components/auth/CodeBoxes";

function redirectAfterSignIn(router: ReturnType<typeof useRouter>) {
  if (typeof window !== "undefined") {
    const pending = localStorage.getItem("pendingInviteToken");
    if (pending) {
      router.push(`/invite/${pending}`);
      router.refresh();
      return;
    }
  }
  router.push("/command");
  router.refresh();
}

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const registered = searchParams.get("registered") === "true";
  const registeredEmail = searchParams.get("email") ?? "";
  const verified = searchParams.get("verified") === "true";
  const reset = searchParams.get("reset") === "true";
  const errorParam = searchParams.get("error");

  // Persist invite token from URL so post-login redirect picks it up
  const inviteTokenParam = searchParams.get("inviteToken");
  if (inviteTokenParam && typeof window !== "undefined") {
    localStorage.setItem("pendingInviteToken", inviteTokenParam);
  }

  // Signing in by an emailed code is the default (#54); a password still works.
  const [usePassword, setUsePassword] = useState(false);
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [digits, setDigits] = useState<string[]>(emptyCode);
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendStatus, setResendStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [showPassword, setShowPassword] = useState(false);

  async function handleResend() {
    if (!registeredEmail || resendStatus !== "idle") return;
    setResendStatus("sending");
    try {
      await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: registeredEmail }),
      });
    } finally {
      setResendStatus("sent");
      setTimeout(() => setResendStatus("idle"), 3000);
    }
  }

  function update(field: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
  }

  async function askForCode(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/email-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.email }),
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
      setCodeSentTo(form.email);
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
      redirectAfterSignIn(router);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await signIn("credentials", {
        email: form.email,
        password: form.password,
        redirect: false,
      });

      if (result?.error) {
        setError("Invalid email or password");
        return;
      }

      redirectAfterSignIn(router);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-3 text-base outline-none focus:border-zinc-600 placeholder:text-zinc-600";

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold mb-8">Sign in</h1>

        {registered && (
          <div className="mb-4 bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-3 text-sm text-zinc-300 space-y-2">
            <p className="font-medium">Account created — check your email</p>
            <p className="text-zinc-500">
              We sent a verification link{registeredEmail ? <> to <span className="text-zinc-300">{registeredEmail}</span></> : ""}.
            </p>
            <button
              onClick={handleResend}
              disabled={resendStatus !== "idle"}
              className="text-zinc-400 hover:text-zinc-200 disabled:opacity-50 underline underline-offset-2 text-sm"
            >
              {resendStatus === "sent" ? "Sent!" : resendStatus === "sending" ? "Sending…" : "Resend email"}
            </button>
          </div>
        )}

        {verified && (
          <div className="mb-4 bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-3 text-base text-green-400">
            Email verified. You can now sign in.
          </div>
        )}

        {reset && (
          <div className="mb-4 bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-3 text-base text-green-400">
            Password updated. You can now sign in.
          </div>
        )}

        {(errorParam === "InvalidToken" || errorParam === "InvalidOrExpiredToken") && (
          <div className="mb-4 bg-zinc-900 border border-zinc-800 rounded-lg px-4 py-3 text-base text-red-400">
            Verification link is invalid or expired. Please register again.
          </div>
        )}

        {!usePassword && codeSentTo && (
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
            </div>
          </div>
        )}

        {!usePassword && !codeSentTo && (
          <form onSubmit={askForCode} className="space-y-3">
            <input
              type="email"
              placeholder="Email"
              value={form.email}
              onChange={update("email")}
              required
              autoComplete="email"
              className={inputClass}
            />
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-zinc-100 text-zinc-900 rounded-lg px-4 py-3 text-base font-medium disabled:opacity-50 mt-1"
            >
              {loading ? "Sending…" : "Email me a code"}
            </button>
            <button
              type="button"
              onClick={() => {
                setUsePassword(true);
                setError(null);
              }}
              className="w-full text-sm text-zinc-500 hover:text-zinc-300"
            >
              Use a password instead
            </button>
          </form>
        )}

        {usePassword && (
          <>
          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="email"
              placeholder="Email"
              value={form.email}
              onChange={update("email")}
              required
              autoComplete="email"
              className={inputClass}
            />
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Password"
                value={form.password}
                onChange={update("password")}
                required
                autoComplete="current-password"
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                    <line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                )}
              </button>
            </div>

            {error && <p className="text-red-400 text-sm">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-zinc-100 text-zinc-900 rounded-lg px-4 py-3 text-base font-medium disabled:opacity-50 mt-1"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setUsePassword(false);
              setError(null);
            }}
            className="mt-3 w-full text-sm text-zinc-500 hover:text-zinc-300"
          >
            Email me a code instead
          </button>
          </>
        )}

        <p className="mt-6 text-sm text-zinc-500 text-center">
          Don&apos;t have an account?{" "}
          <Link href="/register" className="text-zinc-300 hover:text-white">
            Create one
          </Link>
        </p>

        {usePassword && (
          <p className="mt-3 text-sm text-zinc-600 text-center">
            <Link href="/forgot-password" className="text-zinc-500 hover:text-zinc-300">
              Forgot password?
            </Link>
          </p>
        )}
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
