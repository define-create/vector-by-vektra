"use client";

// The Club's join link (#59), for bringing newcomers in at the court: copy
// or share it, or show its QR code, drawn here in the browser. Replace link
// stops the old link and QR code working at once.
//
// Until the link is first copied or shared, the Club's name can be edited
// here, so a Club named after its creator is fixed before anyone sees it.
// The first time a Guest Admin shares it from their phone, they're asked to
// add their email, so the Club doesn't depend on one phone (#84). Neither
// stops the sharing.

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import QRCode from "qrcode";
import { AdminEmailAsk } from "@/components/auth/AdminEmailAsk";
import { MAX_CLUB_NAME_LENGTH } from "@/lib/names";
import { noteAdminEmailAsked, wasAdminEmailAsked } from "@/lib/enter/device-prefs";

interface JoinLink {
  clubId: string;
  clubName: string;
  url: string;
  /** Copied or shared before (#84). */
  shared: boolean;
}

const FAILED = "Something went wrong. Please try again.";
const API = "/api/admin/club/join-link";

async function load(init?: RequestInit): Promise<JoinLink> {
  const res = await fetch(API, init);
  const data = (await res.json().catch(() => ({}))) as Partial<JoinLink> & { error?: string };
  if (!res.ok || !data.url || !data.clubName || !data.clubId) throw new Error(data.error ?? FAILED);
  return { clubId: data.clubId, clubName: data.clubName, url: data.url, shared: data.shared === true };
}

const button =
  "rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-200 hover:border-zinc-500 disabled:opacity-50";
const input =
  "min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-zinc-500 focus:outline-none";

export default function AdminJoinLinkPage() {
  const [link, setLink] = useState<JoinLink | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const { data: session } = useSession();
  const isGuest = session?.user?.guest === true;

  /** Offered until the link is first shared. */
  const [canRename, setCanRename] = useState(false);
  const [newName, setNewName] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  /** The Club's first share is noted once. */
  const shareNoted = useRef(false);
  const [askEmail, setAskEmail] = useState(false);

  useEffect(() => {
    load().then(
      (l) => {
        setLink(l);
        setCanRename(!l.shared);
        shareNoted.current = l.shared;
      },
      (e: Error) => setError(e.message),
    );
  }, []);

  /**
   * After a copy or share: the rename offer ends, the Club's first share is
   * noted, and a Guest sharing from this phone for the first time is asked to
   * add their email. Never in the way of sharing.
   */
  function noteShared(clubId: string) {
    setCanRename(false);
    setNewName(null);
    if (isGuest && !wasAdminEmailAsked("share", clubId)) {
      noteAdminEmailAsked("share", clubId);
      setAskEmail(true);
    }
    if (shareNoted.current) return;
    shareNoted.current = true;
    fetch(`${API}/shared`, { method: "POST" }).catch(() => {
      /* not noted: sharing still worked */
    });
  }

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (newName === null) return;
    setBusy(true);
    setNameError(null);
    try {
      const res = await fetch("/api/admin/club", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName }),
      });
      const data = (await res.json().catch(() => ({}))) as { clubName?: string; error?: string };
      if (!res.ok || !data.clubName) {
        setNameError(data.error ?? FAILED);
        return;
      }
      setLink((l) => (l ? { ...l, clubName: data.clubName! } : l));
      setNewName(null);
      router.refresh(); // the header shows the new name
    } catch {
      setNameError(FAILED);
    } finally {
      setBusy(false);
    }
  }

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
    noteShared(link.clubId);
  }

  async function share() {
    if (!link) return;
    try {
      await navigator.share({ title: `Join ${link.clubName} on Vector`, url: link.url });
    } catch {
      return; // closed without sharing
    }
    noteShared(link.clubId);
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
          {newName !== null ? (
            <form onSubmit={saveName} className="flex flex-col gap-2">
              <div className="flex gap-2">
                <input
                  aria-label="Club name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  maxLength={MAX_CLUB_NAME_LENGTH}
                  autoFocus
                  className={input}
                />
                <button type="submit" disabled={busy} className={button}>
                  Save
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setNewName(null);
                    setNameError(null);
                  }}
                  className={button}
                >
                  Cancel
                </button>
              </div>
              {nameError && <p className="text-sm text-red-400">{nameError}</p>}
            </form>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-zinc-100">{link.clubName}</p>
              {canRename && (
                <button type="button" onClick={() => setNewName(link.clubName)} className={button}>
                  Edit name
                </button>
              )}
            </div>
          )}
          {canRename && newName === null && (
            <p className="-mt-2 text-sm text-zinc-400">Everyone who joins sees this name. Fix it before you share.</p>
          )}

          <div className="self-center rounded-lg bg-white p-3">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element -- a data URL drawn here, not a file to optimise
              <img src={qr} alt="QR code for the join link" className="h-56 w-56" />
            ) : (
              <div className="h-56 w-56" />
            )}
          </div>

          <p className="break-all text-sm text-zinc-300">{link.url}</p>

          {askEmail && <AdminEmailAsk clubName={link.clubName} onDone={() => setAskEmail(false)} />}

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
