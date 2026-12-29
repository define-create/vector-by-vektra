"use client";

import { useState, useEffect } from "react";
import { BottomSheet } from "@/components/BottomSheet";
import { Button } from "@/components/Button";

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
      /* Success state */
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="40"
          height="40"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-emerald-400"
        >
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
        <p className="text-base font-semibold text-zinc-100">Thanks for the feedback!</p>
        <p className="text-sm text-zinc-400">We&apos;ll reply to {userEmail}</p>
      </div>
    );
  }

  return (
  /* Form */
  <form onSubmit={handleSubmit} className="flex flex-col gap-4">
    {/* Reply-to info */}
    <p className="text-xs text-zinc-500">
      We&apos;ll reply to: <span className="text-zinc-400">{userEmail}</span>
    </p>

    {/* Subject */}
    <div className="flex flex-col gap-1">
      <label
        htmlFor="feedback-subject"
        className="text-xs font-medium uppercase tracking-widest text-zinc-500"
      >
        Subject <span className="normal-case tracking-normal text-zinc-600">(optional)</span>
      </label>
      <input
        id="feedback-subject"
        type="text"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        maxLength={200}
        placeholder="e.g. Bug report, feature idea…"
        className="w-full rounded-control border border-zinc-700 bg-zinc-800 px-4 py-3 text-sm text-zinc-50 placeholder-zinc-600 focus:border-zinc-500 focus:outline-none"
      />
    </div>

    {/* Message */}
    <div className="flex flex-col gap-1">
      <label
        htmlFor="feedback-message"
        className="text-xs font-medium uppercase tracking-widest text-zinc-500"
      >
        Message
      </label>
      <textarea
        id="feedback-message"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        maxLength={2000}
        rows={5}
        placeholder="Tell us what's on your mind…"
        className="w-full resize-none rounded-control border border-zinc-700 bg-zinc-800 px-4 py-3 text-sm text-zinc-50 placeholder-zinc-600 focus:border-zinc-500 focus:outline-none"
      />
    </div>

    {/* Error */}
    {error && <p className="text-sm text-red-400">{error}</p>}

    {/* Submit */}
    <Button kind="main" full type="submit" disabled={!message.trim() || submitting}>
      {submitting ? "Sending…" : "Send Feedback"}
    </Button>
  </form>
  );
}
