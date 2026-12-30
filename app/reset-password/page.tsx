"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/Button";
import { Field } from "@/components/Field";
import { Notice } from "@/components/Notice";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [form, setForm] = useState({ password: "", confirm: "" });
  const [error, setError] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!token) {
    return (
      <div className="space-y-4">
        <Notice kind="error" title="This reset link doesn't work" stays />
        <p className="text-sm text-zinc-500 text-center">
          <Link href="/forgot-password" className="text-zinc-300 hover:text-white">
            Request a new one
          </Link>
        </p>
      </div>
    );
  }

  function update(field: keyof typeof form) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
      setMismatch(false);
    };
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (form.password !== form.confirm) {
      setMismatch(true);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: form.password }),
      });

      if (res.ok) {
        router.push("/sign-in?reset=true");
      } else {
        const data = await res.json() as { error?: string };
        setError(data.error ?? "Something went wrong. Please try again.");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-3">
        <Field
          label="New password"
          type="password"
          value={form.password}
          onChange={update("password")}
          required
          autoComplete="new-password"
        />
        <Field
          label="Confirm new password"
          type="password"
          value={form.confirm}
          onChange={update("confirm")}
          required
          autoComplete="new-password"
          problem={mismatch ? "Passwords do not match." : null}
        />

        {error && (
          <Notice
            kind="error"
            title="Couldn't reset your password"
            actions={[
              <ButtonLink key="new" kind="secondary" small href="/forgot-password">
                Request a new link
              </ButtonLink>,
            ]}
          >
            {error}
          </Notice>
        )}

        <Button kind="main" full type="submit" disabled={loading} className="mt-1">
          {loading ? "Resetting…" : "Reset password"}
        </Button>
      </form>

      <p className="mt-6 text-sm text-zinc-500 text-center">
        <Link href="/sign-in" className="text-zinc-300 hover:text-white">
          Back to sign in
        </Link>
      </p>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold mb-8">Reset password</h1>
        <Suspense>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </div>
  );
}
