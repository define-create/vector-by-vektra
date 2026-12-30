"use client";

import { useState, useEffect } from "react";
import { BottomSheet } from "@/components/BottomSheet";
import { Button } from "@/components/Button";
import { Field, TextArea } from "@/components/Field";
import { Notice } from "@/components/Notice";

interface Props {
  open: boolean;
  onClose: () => void;
  userEmail: string;
}

/** Mounted only while open, so it opens empty every time (#50). */
export function FeedbackSheet({ open, onClose, userEmail }: Props) {
  if (!open) return null;
  return (
    <BottomSheet title="Send Feedback" onClose={onClose}>
      <FeedbackForm onClose={onClose} userEmail={userEmail} />
    </BottomSheet>
  );
}

function FeedbackForm({ onClose, userEmail }: Omit<Props, "open">) {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  // Auto-close after success
  useEffect(() => {
    if (!success) return;
    const timer = setTimeout(onClose, 2000);
    return () => clearTimeout(timer);
  }, [success, onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim() || submitting) return;

    setSubmitting(true);
    setError("");

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: subject.trim(), message: message.trim() }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "Something went wrong. Please try again.");
        setSubmitting(false);
        return;
      }

      setSuccess(true);
    } catch {
      setError("Network error. Please try again.");
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      /* Sent: a Done notice (#120) */
      <Notice kind="done" title="Thanks for the feedback" stays>
        We&apos;ll reply to {userEmail}.
      </Notice>
    );
  }

  return (
  /* Form */
  <form onSubmit={handleSubmit} className="flex flex-col gap-4">
    {/* Reply-to info */}
    <p className="text-caption text-meta">
      We&apos;ll reply to: <span className="text-zinc-400">{userEmail}</span>
    </p>

    {/* Subject */}
    <Field
      label={<>Subject <span className="text-meta">(optional)</span></>}
      type="text"
      value={subject}
      onChange={(e) => setSubject(e.target.value)}
      maxLength={200}
      placeholder="e.g. Bug report, feature idea…"
    />

    {/* Message */}
    <TextArea
      label="Message"
      value={message}
      onChange={(e) => setMessage(e.target.value)}
      maxLength={2000}
      rows={5}
      placeholder="Tell us what's on your mind…"
    />

    {/* Error */}
    {error && (
      <Notice kind="error" title="Couldn't send your feedback" onClose={() => setError("")}>
        {error}
      </Notice>
    )}

    {/* Submit */}
    <Button kind="main" full type="submit" disabled={!message.trim() || submitting}>
      {submitting ? "Sending…" : "Send Feedback"}
    </Button>
  </form>
  );
}
