"use client";

import { Suspense, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import EmailCodeSignIn from "@/components/auth/EmailCodeSignIn";
import StartTracking from "@/components/auth/StartTracking";
import { forgetGuestOnThisDevice, pathAfterSignIn } from "@/lib/after-sign-in";

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const verified = searchParams.get("verified") === "true";
  const reset = searchParams.get("reset") === "true";
  const errorParam = searchParams.get("error");
  const next = searchParams.get("next");

  // Persist invite token from URL so post-login redirect picks it up
  const inviteTokenParam = searchParams.get("inviteToken");
  if (inviteTokenParam && typeof window !== "undefined") {
    localStorage.setItem("pendingInviteToken", inviteTokenParam);
  }

  // Signing in by an emailed code is the default (#54); a password still works.
  const [usePassword, setUsePassword] = useState(false);
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function signedIn() {
    await forgetGuestOnThisDevice();
    router.push(pathAfterSignIn(next));
    router.refresh();
  }

  function update(field: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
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

      await signedIn();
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
            That verification link has expired. Sign in with a code to verify your email.
          </div>
        )}

        {!usePassword && (
          <EmailCodeSignIn onSignedIn={signedIn}>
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
          </EmailCodeSignIn>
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
          New to the Club? Ask a member for its link or QR code.
        </p>
        <p className="mt-2 text-sm text-zinc-500 text-center">
          New to Vector?{" "}
          <Link href="/demo" className="text-zinc-300 hover:text-white">
            Look around the demo
          </Link>
        </p>
        <p className="mt-2 text-sm text-zinc-500 text-center">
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

        <StartTracking />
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
