"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import MatchCard from "./MatchCard";
import PlayerPicker from "./PlayerPicker";
import ScoreSheet from "./ScoreSheet";
import { CheckIcon, errorBox, offButton, primaryButton, textLink } from "./ui";
import { MAX_NOTE_LENGTH } from "@/lib/dispute";
import { loadScheme } from "@/lib/enter/device-prefs";
import { teamNames, toBatchMatch, type Draft, type DraftPlayer, type Team } from "@/lib/enter/draft";
import {
  asDraft,
  choosePlayer,
  matchKey,
  personKey,
  problemsOf,
  setCardScore,
  startReview,
  swapPlayers,
  takenIn,
  type ReadMatch,
} from "@/lib/enter/review";

export interface RecordedResult {
  id: string;
  /** The four Players, the one disputing first, then their partner. */
  players: [DraftPlayer, DraftPlayer, DraftPlayer, DraftPlayer];
  /** The disputing Player's Team first; both null when it has several Games. */
  scores: Draft["scores"];
  /** As recorded, e.g. "Sam & Jordan beat Riley & Casey 11–7". */
  text: string;
  /** Who recorded it, when, and the Event. */
  details: string;
}

const CARD = 1;
const noSubscription = () => () => {};

/**
 * Raising a Dispute (#47): a copy of the Match that the Player changes into
 * the right result, on the same card, name picker and score pad as the review
 * of a typed round. Nothing about the Match changes by sending it.
 */
export default function DisputeView({
  recorded,
  me,
  roster,
}: {
  recorded: RecordedResult;
  me: { playerId: string; name: string };
  /** The Event's Roster, offered first. */
  roster: DraftPlayer[];
}) {
  const scheme = useSyncExternalStore(noSubscription, loadScheme, () => "dark" as const);

  const [original] = useState(() => {
    const names = recorded.players.map((player) => ({ written: "", player, unsure: false, guesses: [] }));
    const match: ReadMatch = { names: names as unknown as ReadMatch["names"], scores: recorded.scores };
    // The right result may be that this Player wasn't in the Match, so they don't have to be.
    return startReview([match], { ...me, canRecordForOthers: true }, null);
  });
  const [review, setReview] = useState(original);
  const [recent, setRecent] = useState<DraftPlayer[]>([]);
  const [note, setNote] = useState("");
  const [picking, setPicking] = useState<{ slot: number; startAtNew?: boolean } | null>(null);
  const [scoring, setScoring] = useState<Team | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/players/recent")
      .then((r) => r.json())
      .then((data: { players?: { id: string; displayName: string }[] }) =>
        setRecent((data.players ?? []).map((p) => ({ kind: "player", id: p.id, name: p.displayName }))),
      )
      .catch(() => {}); // The Roster and search still work.
  }, []);

  const card = review.cards[0]!;
  const draft = asDraft(card);
  const problems = problemsOf(review, card);
  const changed = matchKey(review, card) !== matchKey(original, original.cards[0]!);
  const isTaken = takenIn(review, CARD);

  // Anyone taken out of the Match can be put back.
  const onRoster = new Set(roster.map(personKey));
  const others = [...recorded.players, ...recent].filter(
    (p, i, all) => !onRoster.has(personKey(p)) && all.findIndex((q) => personKey(q) === personKey(p)) === i,
  );

  const scored = (score: number) => {
    const other: Team = scoring === 0 ? 1 : 0;
    setReview((r) => setCardScore(r, CARD, scoring!, score));
    setScoring(card.scores[other] === null ? other : null);
  };

  async function send() {
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      const { team1, team2, score } = toBatchMatch(draft, false);
      const res = await fetch(`/api/matches/${recorded.id}/dispute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ team1, team2, score, note }),
      });
      if (res.ok) {
        // Don't refresh here: the page sends a disputed Match's visitors to the Match.
        setSent(true);
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      setError(data.message ?? "Your Dispute wasn’t sent. Try again.");
    } catch {
      setError("Network error — please try again");
    }
    setSending(false);
  }

  const shell = "enter-screen flex h-full flex-col bg-(--em-bg) text-(--em-ink)";

  if (sent) {
    return (
      <div className={shell} data-scheme={scheme}>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center" role="status">
          <span className="text-(--em-act-text)">
            <CheckIcon />
          </span>
          <h2 className="text-2xl font-bold">Dispute sent</h2>
          <p className="text-(--em-sub)">
            The Match is marked Disputed for everyone who played in it. It keeps counting until the Dispute is settled.
          </p>
        </div>
        <div className="px-3.5 pt-2 pb-3">
          <Link href="/command" className={primaryButton}>
            Done
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={shell} data-scheme={scheme}>
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-3.5 pt-2 pb-3 leading-tight">
        <div className="flex min-h-10 items-center gap-2.5">
          <Link href="/command" className={`${textLink} py-1.5 pr-1`}>
            ‹ Back
          </Link>
          <h2 className="text-xl font-bold">Dispute a Match</h2>
        </div>
        <div className="grid gap-1 text-[15px]">
          <p className="font-semibold">{recorded.text}</p>
          <p className="text-(--em-sub)">{recorded.details}</p>
        </div>
        <p className="text-[15px] text-(--em-sub)">
          Change it into the right result: tap a name or a score.
          {recorded.scores[0] === null && " It was recorded with several Games: enter one score for the Match."}
        </p>

        <MatchCard
          card={card}
          problems={problems}
          kept={false}
          pool={[]}
          isTaken={isTaken}
          onName={(slot, startAtNew) => setPicking({ slot, startAtNew })}
          onPick={(slot, player) => setReview((r) => choosePlayer(r, CARD, slot, player))}
          onFill={() => {}}
          onScoreBox={setScoring}
          onScore={(team, score) => setReview((r) => setCardScore(r, CARD, team, score))}
        />

        <label className="grid gap-1.5 text-[15px] font-semibold">
          Note (optional)
          <textarea
            value={note}
            maxLength={MAX_NOTE_LENGTH}
            rows={3}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Anything that helps settle it"
            className="w-full resize-y rounded-[14px] border-2 border-(--em-line) bg-(--em-soft) p-3 text-base leading-normal font-normal text-(--em-ink) placeholder:text-(--em-sub) placeholder:opacity-70"
          />
        </label>
      </div>

      <div className="grid gap-3 px-3.5 pt-2 pb-3">
        {error && (
          <p role="alert" className={errorBox}>
            {error}
          </p>
        )}
        {sending || !changed || problems.length > 0 ? (
          <button type="button" className={offButton} disabled>
            {sending ? "Sending…" : problems.length > 0 ? "Finish the result to send" : "Change what’s wrong to send"}
          </button>
        ) : (
          <button type="button" className={primaryButton} onClick={send}>
            Send Dispute
          </button>
        )}
      </div>

      {picking && (
        <PlayerPicker
          name={card.names[picking.slot]!}
          choices={{ roster, recent: others }}
          isTaken={isTaken}
          startAtNew={picking.startAtNew}
          swap={(picking.slot < 2 ? [2, 3] : [0, 1]).flatMap((slot) => {
            const player = card.names[slot]!.player;
            return player ? [{ slot, player }] : [];
          })}
          onSwap={(slot) => {
            setReview((r) => swapPlayers(r, CARD, picking.slot, slot));
            setPicking(null);
          }}
          onPick={(player) => {
            setReview((r) => choosePlayer(r, CARD, picking.slot, player));
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
      {scoring !== null && (
        <ScoreSheet key={scoring} team={teamNames(draft, scoring)} onScore={scored} onClose={() => setScoring(null)} />
      )}
    </div>
  );
}
