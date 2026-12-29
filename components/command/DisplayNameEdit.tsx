"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/Button";
import { Field } from "@/components/Field";

interface Props {
  displayName: string;
}

export function DisplayNameEdit({ displayName }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(displayName);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function startEdit() {
    setValue(displayName);
    setError(null);
    setEditing(true);
  }

  function cancel() {
    setEditing(false);
    setError(null);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/players/me/display-name", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: value }),
      });
      if (res.ok) {
        setEditing(false);
        router.refresh();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? "Save failed. Please try again.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-zinc-300">{displayName}</span>
        <button
          type="button"
          onClick={startEdit}
          aria-label="Edit display name"
          className="text-zinc-500 hover:text-zinc-300 text-base leading-none"
        >
          ✎
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Field
        label="Display name"
        type="text"
        value={value}
        onChange={(e) => { setValue(e.target.value); setError(null); }}
        maxLength={50}
        autoFocus
        problem={error}
      />
      <div className="flex items-center gap-2">
        <Button kind="main" small onClick={save} disabled={saving || !value.trim() || value.trim() === displayName}>
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button kind="secondary" small onClick={cancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
