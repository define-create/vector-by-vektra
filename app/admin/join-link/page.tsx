"use client";

// The Club's join link (#59), for bringing newcomers in at the court: copy
// or share it, or show its QR code, drawn here in the browser. Replace link
// stops the old link and QR code working at once.

import { useEffect, useState } from "react";
import QRCode from "qrcode";

interface JoinLink {
  clubName: string;
  url: string;
}

const FAILED = "Something went wrong. Please try again.";
const API = "/api/admin/club/join-link";

async function load(init?: RequestInit): Promise<JoinLink> {
  const res = await fetch(API, init);
  const data = (await res.json().catch(() => ({}))) as Partial<JoinLink> & { error?: string };
  if (!res.ok || !data.url || !data.clubName) throw new Error(data.error ?? FAILED);
  return { clubName: data.clubName, url: data.url };
}

const button =
  "rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-200 hover:border-zinc-500 disabled:opacity-50";

export default function AdminJoinLinkPage() {
  const [link, setLink] = useState<JoinLink | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    load().then(setLink, (e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!link) return;
    let current = true;
    QRCode.toString(link.url, { type: "svg", margin: 1 }).then((svg) => {
      if (current) setQr(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
    });
    return () => {
      current = false;
    };
  }, [link]);

  async function copy() {
    if (!link) return;
    await navigator.clipboard.writeText(link.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function share() {
    if (!link) return;
    try {
      await navigator.share({ title: `Join ${link.clubName} on Vector`, url: link.url });
    } catch {
      /* closed without sharing */
    }
  }

  async function replace() {
    setBusy(true);
    setError(null);
    try {
      setQr(null);
      setLink(await load({ method: "POST" }));
      setConfirming(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <div className="flex flex-col gap-6 max-w-md">
      <div>
        <h1 className="text-2xl font-bold text-zinc-50">Join link</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Newcomers open this link or scan the code, type their name, and they&apos;re in.
        </p>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {link && (
        <div className="flex flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
          <p className="font-semibold text-zinc-100">{link.clubName}</p>

          <div className="self-center rounded-lg bg-white p-3">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element -- a data URL drawn here, not a file to optimise
              <img src={qr} alt="QR code for the join link" className="h-56 w-56" />
            ) : (
              <div className="h-56 w-56" />
            )}
          </div>

          <p className="break-all text-sm text-zinc-300">{link.url}</p>

          <div className="flex gap-2">
            <button type="button" onClick={copy} className={button}>
              {copied ? "Copied" : "Copy"}
            </button>
            {canShare && (
              <button type="button" onClick={share} className={button}>
                Share
              </button>
            )}
          </div>

          {confirming ? (
            <div className="flex flex-col gap-2 rounded-lg border border-zinc-700 p-3">
              <p className="text-sm text-zinc-300">
                The old link and QR code stop working at once. Anyone who has them will need the new one.
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={replace} disabled={busy} className={button}>
                  Replace
                </button>
                <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={button}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className={`${button} self-start text-zinc-400`}>
              Replace link
            </button>
          )}
        </div>
      )}
    </div>
  );
}
