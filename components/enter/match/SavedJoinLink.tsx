"use client";

// The Join link on the Saved screen of the Match that started a Club (#101):
// a plain line on what it's for, naming the Players from the Match, the QR
// code to scan off this phone, and the link to send to the group chat.
//
// The link loads once the session knows this Account is the Club's Admin, so
// that "Send the link" opens the share menu straight from the tap. A share
// here is noted as the Club's share, as on the Join link page, but asks a
// Guest for no email: the Saved screen's own "Add your email" covers it.
// Renaming the Club stays in Admin.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  canShare,
  joinLinkQrCode,
  loadJoinLink,
  noteJoinLinkShared,
  shareJoinLink,
  type JoinLink,
} from "@/components/join-link/client";
import { andList } from "@/lib/names";
import { outlineButton, smallText, textLink } from "./ui";

export default function SavedJoinLink({
  others,
  ready,
}: {
  /** The Players from the Match, other than the Recorder. */
  others: string[];
  /** Settles once the session has caught up with the new Club. */
  ready: Promise<unknown>;
}) {
  const [link, setLink] = useState<JoinLink | null>(null);
  const [failed, setFailed] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  /** What a copy said, where there's no share menu. */
  const [copied, setCopied] = useState<string | null>(null);
  const shareNoted = useRef(false);

  useEffect(() => {
    let current = true;
    ready
      .catch(() => {})
      .then(() => loadJoinLink())
      .then(
        (l) => {
          if (!current) return;
          setLink(l);
          shareNoted.current = l.shared;
          return joinLinkQrCode(l.url).then((src) => current && setQr(src));
        },
        () => current && setFailed(true),
      );
    return () => {
      current = false;
    };
  }, [ready]);

  function noteShared() {
    if (shareNoted.current) return;
    shareNoted.current = true;
    noteJoinLinkShared();
  }

  async function send() {
    if (!link) return;
    if (canShare()) {
      if (await shareJoinLink(link)) noteShared();
      return;
    }
    try {
      await navigator.clipboard.writeText(link.url);
    } catch {
      setCopied("Couldn’t copy the link. Show the QR code instead.");
      return;
    }
    setCopied("Link copied. Paste it in your group chat.");
    noteShared();
  }

  return (
    <div className="grid w-full gap-3">
      <p className="text-[15px] text-balance">
        So {andList(others)} can join and see their stats: let them scan the code on your phone, or send the link to
        your group chat. They just type their name.
      </p>
      {failed ? (
        <p className={smallText}>
          Couldn&rsquo;t load the Join link.{" "}
          <Link href="/admin/join-link" className={textLink}>
            Open it in Admin
          </Link>
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className={outlineButton}
            aria-expanded={showQr}
            disabled={!link}
            onClick={() => setShowQr((s) => !s)}
          >
            {showQr ? "Hide the QR code" : "Show the QR code"}
          </button>
          <button type="button" className={outlineButton} disabled={!link} onClick={send}>
            Send the link
          </button>
        </div>
      )}
      {showQr && (
        <div className="justify-self-center rounded-card bg-white p-3">
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element -- a data URL drawn here, not a file to optimise
            <img src={qr} alt="QR code for the Join link" className="h-56 w-56" />
          ) : (
            <div className="h-56 w-56" />
          )}
        </div>
      )}
      {copied && (
        <p role="status" className={smallText}>
          {copied}
        </p>
      )}
    </div>
  );
}
