"use client";

// A new Account is asked for its Nickname once (#56), straight after its
// first code sign-in, in the signed-out layout (#128). Until it's given,
// every page comes here (proxy.ts).

import { useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { MAX_NAME_LENGTH } from "@/lib/names";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";
import { SignedOutPage } from "@/components/SignedOutPage";

export default function WelcomeForm({ initialName }: { initialName: string }) {
  const router = useRouter();
  const { update } = useSession();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/account/name", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      await update({ nameGiven: true });
      router.push("/command");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SignedOutPage title="Pick a nickname" line="Other Players see it on Matches and Leaderboards.">
      <form onSubmit={save} className="flex flex-col gap-3">
        <Field
          label="Nickname"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          autoFocus
          maxLength={MAX_NAME_LENGTH}
          problem={error}
        />
        <Button kind="main" full type="submit" disabled={saving}>
          {saving ? "Saving…" : "Continue"}
        </Button>
      </form>
    </SignedOutPage>
  );
}
