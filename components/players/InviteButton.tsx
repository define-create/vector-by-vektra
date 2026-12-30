"use client";

// The Invite sheet (#66): it makes the Invite as it opens and shows its QR
// code, drawn here in the browser as for the join link, so it can be handed
// over at the court. Share (where the phone offers it) and Copy link send it
// by text; email stays optional. Reopening shows the same Invite. The Saved
// screen opens it with its own button (#69).

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { BottomSheet } from "@/components/BottomSheet";
import { Button, buttonClass } from "@/components/Button";
import { Field } from "@/components/Field";
import { Notice, type Problem } from "@/components/Notice";
import { LoadingShape } from "@/components/LoadingRows";
import { useToast } from "@/components/Toast";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Props {
  playerId: string;
  playerName: string;
  playerFirstName: string;
  /** The button that opens the sheet, when it isn't "✦ Invite <first name>". */
  label?: string;
  triggerClassName?: string;
}

const TRIGGER_CLASS = buttonClass({ kind: "secondary", small: true, className: "flex-1" });

const SOMETHING_WENT_WRONG = "Something went wrong. Please try again.";

/** Makes an Invite, emailed too when there's an address; its full link, or why not. */
async function createInvite(playerId: string, email?: string): Promise<{ link: string } | { error: string }> {
  try {
    const res = await fetch("/api/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(email ? { playerId, email } : { playerId }),
    });
    const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
    if (!res.ok || !data.token) return { error: data.error ?? SOMETHING_WENT_WRONG };
    return { link: `${window.location.origin}/invite/${data.token}` };
  } catch {
    return { error: "Network error. Please try again." };
  }
}

// ---------------------------------------------------------------------------
// InviteButton
// ---------------------------------------------------------------------------

export default function InviteButton({ playerId, playerName, playerFirstName, label, triggerClassName }: Props) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  /** What went wrong, and why: making the Invite, or copying its link. */
  const [error, setError] = useState<Problem | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [emailSent, setEmailSent] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  /** Why the email couldn't be sent: shown on the email field. */
  const [emailProblem, setEmailProblem] = useState<string | null>(null);
  // One Invite per sheet: a second tap while it's being made doesn't make another.
  const creating = useRef(false);
  const { toast, show } = useToast();

  useEffect(() => {
    if (!link) return;
    let current = true;
    QRCode.toString(link, { type: "svg", margin: 1 }).then((svg) => {
      if (current) setQr(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
    });
    return () => {
      current = false;
    };
  }, [link]);

  async function openSheet() {
    setSheetOpen(true);
    if (link || creating.current) return;
    creating.current = true;
    setLoading(true);
    setError(null);
    const result = await createInvite(playerId);
    if ("link" in result) setLink(result.link);
    else setError({ title: "Couldn't make the Invite", why: result.error });
    setLoading(false);
    creating.current = false;
  }

  function closeSheet() {
    setSheetOpen(false);
    setError(null);
    setEmailSent(false);
    setEmail("");
    setEmailProblem(null);
  }

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      show("Link copied");
    } catch {
      setError({ title: "Couldn't copy the link", why: "Your browser didn't allow it. Use Share, or show the code." });
    }
  }

  async function shareLink() {
    if (!link) return;
    try {
      await navigator.share({ title: `${playerName}'s history on Vector`, url: link });
    } catch {
      /* closed without sharing */
    }
  }

  async function sendEmail() {
    if (!email.trim()) return;
    setEmailSending(true);
    setEmailProblem(null);
    const result = await createInvite(playerId, email.trim());
    if ("link" in result) setEmailSent(true);
    else setEmailProblem(result.error);
    setEmailSending(false);
  }

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <>
      {/* Trigger */}
      <button type="button" onClick={openSheet} className={triggerClassName ?? TRIGGER_CLASS}>
        {label ?? `✦ Invite ${playerFirstName}`}
      </button>

      {sheetOpen && (
        <BottomSheet title={`Invite ${playerName}`} onClose={closeSheet}>
          <p className="font-mono text-xs text-zinc-500 mt-1 mb-6">
            Show them this code at the court, or send them the link.
          </p>

          {loading && <LoadingShape label="Making the Invite" className="mx-auto mb-4 size-54 rounded-card" />}

          {link && (
            <>
              <div className="mx-auto mb-4 w-fit rounded-card bg-white p-3">
                {qr ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a data URL drawn here, not a file to optimise
                  <img src={qr} alt={`QR code for ${playerName}'s Invite`} className="h-48 w-48" />
                ) : (
                  <div className="h-48 w-48" />
                )}
              </div>
              <div className="flex gap-2 mb-5">
                <Button kind="main" onClick={copyLink} className="flex-1">
                  Copy link
                </Button>
                {canShare && (
                  <Button kind="secondary" onClick={shareLink} className="flex-1">
                    Share
                  </Button>
                )}
              </div>
            </>
          )}

          {link && (
            <>
              {/* Divider */}
              <div className="h-px bg-[#1c1c1f] mb-5" />

              {/* Send by email */}
              {emailSent ? (
                <Notice kind="done" title="Invite sent" onClose={() => setEmailSent(false)}>
                  They&apos;ll get an email with the link.
                </Notice>
              ) : (
                <>
                  <Field
                    label={<>Send by email <span className="text-meta">(optional)</span></>}
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setEmailProblem(null);
                    }}
                    placeholder="their@email.com"
                    problem={emailProblem}
                    className="mb-2.5"
                  />
                  <Button kind="secondary" full onClick={sendEmail} disabled={emailSending || !email.trim()}>
                    {emailSending ? "Sending…" : "Email the Invite →"}
                  </Button>
                </>
              )}
            </>
          )}

          {error && (
            <Notice kind="error" title={error.title} onClose={() => setError(null)} className="mt-3">
              {error.why}
            </Notice>
          )}
        </BottomSheet>
      )}
      {toast}
    </>
  );
}
