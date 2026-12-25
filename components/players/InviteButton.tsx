"use client";

// The Invite sheet (#66): it makes the Invite as it opens and shows its QR
// code, drawn here in the browser as for the join link, so it can be handed
// over at the court. Share (where the phone offers it) and Copy link send it
// by text; email stays optional. Reopening shows the same Invite. The Saved
// screen opens it with its own button (#69).

import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";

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

const TRIGGER_CLASS =
  "flex-1 py-2.5 rounded-lg text-xs font-medium text-center text-emerald-400 border border-emerald-400/22 transition-colors";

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
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [email, setEmail] = useState("");
  const [emailSent, setEmailSent] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  // One Invite per sheet: a second tap while it's being made doesn't make another.
  const creating = useRef(false);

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
    else setError(result.error);
    setLoading(false);
    creating.current = false;
  }

  function closeSheet() {
    setSheetOpen(false);
    setError(null);
    setCopied(false);
    setEmailSent(false);
    setEmail("");
  }

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Clipboard access denied.");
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
    setError(null);
    const result = await createInvite(playerId, email.trim());
    if ("link" in result) setEmailSent(true);
    else setError(result.error);
    setEmailSending(false);
  }

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <>
      {/* Trigger */}
      <button
        type="button"
        onClick={openSheet}
        className={triggerClassName ?? TRIGGER_CLASS}
        style={triggerClassName ? undefined : { background: "rgba(52,211,153,0.10)" }}
      >
        {label ?? `✦ Invite ${playerFirstName}`}
      </button>

      {/* Bottom sheet */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end"
          onClick={closeSheet}
        >
          <div
            className="mx-auto w-full max-w-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#09090b] border-t border-white/5 rounded-t-3xl px-4 pt-0 pb-10">
              {/* Handle */}
              <div className="w-8 h-1 bg-zinc-700 rounded-full mx-auto mt-3 mb-5" />

              {/* Header */}
              <h2 className="text-xl font-bold text-zinc-50 tracking-tight">Invite {playerName}</h2>
              <p className="font-mono text-xs text-zinc-500 mt-1 mb-6">
                Show them this code at the court, or send them the link.
              </p>

              {loading && <p className="font-mono text-xs text-zinc-500 mb-5">Making the Invite…</p>}

              {link && (
                <>
                  <div className="mx-auto mb-4 w-fit rounded-2xl bg-white p-3">
                    {qr ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a data URL drawn here, not a file to optimise
                      <img src={qr} alt={`QR code for ${playerName}'s Invite`} className="h-48 w-48" />
                    ) : (
                      <div className="h-48 w-48" />
                    )}
                  </div>
                  <div className="flex gap-2 mb-5">
                    <button
                      type="button"
                      onClick={copyLink}
                      className="flex-1 bg-zinc-50 text-zinc-900 font-mono text-xs font-bold rounded-xl py-3"
                    >
                      {copied ? "Copied" : "Copy link"}
                    </button>
                    {canShare && (
                      <button
                        type="button"
                        onClick={shareLink}
                        className="flex-1 bg-[#18181b] border border-zinc-800 text-zinc-200 font-mono text-xs font-bold rounded-xl py-3"
                      >
                        Share
                      </button>
                    )}
                  </div>
                </>
              )}

              {link && (
                <>
                  {/* Divider */}
                  <div className="h-px bg-[#1c1c1f] mb-5" />

                  {/* Send by email */}
                  <p className="text-xs font-bold uppercase tracking-widest text-zinc-50 mb-2.5">
                    Send by email{" "}
                    <span className="font-normal normal-case tracking-normal text-zinc-500">— optional</span>
                  </p>
                  {emailSent ? (
                    <p className="text-sm text-emerald-400 font-medium">Invite sent!</p>
                  ) : (
                    <>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="their@email.com"
                        className="w-full bg-[#18181b] border border-zinc-800 rounded-xl px-3.5 py-3 text-sm text-zinc-100 placeholder-zinc-600 outline-none focus:border-zinc-600 mb-2.5"
                      />
                      <button
                        type="button"
                        onClick={sendEmail}
                        disabled={emailSending || !email.trim()}
                        className="w-full bg-[#18181b] border border-zinc-800 rounded-xl py-3 text-sm font-semibold text-zinc-400 disabled:opacity-50"
                      >
                        {emailSending ? "Sending…" : "Email the Invite →"}
                      </button>
                    </>
                  )}
                </>
              )}

              {error && (
                <p className="text-xs text-red-400 text-center mt-3">{error}</p>
              )}

              <button
                type="button"
                onClick={closeSheet}
                className="w-full text-center font-mono text-[11px] uppercase tracking-widest text-zinc-600 mt-5"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
