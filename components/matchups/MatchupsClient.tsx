"use client";

import { useEffect, useId, useState } from "react";
import PlayerPairSelector, { type SlotPlayer } from "@/components/matchups/PlayerPairSelector";
import ProjectionCard from "@/components/matchups/ProjectionCard";
import HistoryCard from "@/components/matchups/HistoryCard";
import ShareButton from "@/components/matchups/ShareButton";
import InviteButton from "@/components/players/InviteButton";
import ProLabel from "@/components/ProLabel";
import { MetricInfoSheet } from "@/components/command/MetricInfoSheet";
import { TERM_INFO } from "@/lib/explanations";
import { Switch } from "@/components/Switch";
import { Notice } from "@/components/Notice";
import { LoadingShape } from "@/components/LoadingRows";
import { Button } from "@/components/Button";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface RecentPlayer {
  id: string;
  displayName: string;
  rating: number;
  claimed: boolean;
  matchCount: number;
}

interface MatchupResponse {
  probability: number;
  moneyline: number | "Even";
  ratingDiff: number;
  confidence: number;
  minConfidence: number;
  volatility: string;
  momentum: number;
  expectationGap: number;
  expectationGapLowSample: boolean;
  history: Array<{
    matchId: string;
    disputed: boolean;
    date: string;
    result: "W" | "L";
    score: string;
    delta: number;
  }>;
  record: string;
  avgMargin: number;
  players: {
    player1: { id: string; displayName: string };
    player2: { id: string; displayName: string };
    player3: { id: string; displayName: string };
    player4: { id: string; displayName: string };
  };
}

interface MatchupsClientProps {
  myPlayerId: string;
  recentOpponents: RecentPlayer[];
  initialPartner: SlotPlayer | null;
  initialOpp1: SlotPlayer | null;
  initialOpp2: SlotPlayer | null;
  /** Whether this Account can send Invites: a Guest can't (#60, #66). */
  canInvite: boolean;
}

// ---------------------------------------------------------------------------
// Chevron icon
// ---------------------------------------------------------------------------

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`text-zinc-400 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function MatchupsClient({
  myPlayerId,
  recentOpponents,
  initialPartner,
  initialOpp1,
  initialOpp2,
  canInvite,
}: MatchupsClientProps) {
  const [anyFour, setAnyFour] = useState(false);
  const anyFourId = useId();
  const [player1, setPlayer1] = useState<SlotPlayer | null>(null);
  const [partner, setPartner] = useState<SlotPlayer | null>(initialPartner);
  const [opp1, setOpp1] = useState<SlotPlayer | null>(initialOpp1);
  const [opp2, setOpp2] = useState<SlotPlayer | null>(initialOpp2);
  const [answer, setAnswer] = useState<{ url: string; data?: MatchupResponse; error?: string } | null>(null);
  /** Counts Try again, so the same Players are asked for again. */
  const [attempt, setAttempt] = useState(0);

  // Collapse by default when all players are pre-populated (See the Matchup on a Match's page).
  // Expand by default when the user navigates from the bottom nav with no pre-selection.
  const [isCollapsed, setIsCollapsed] = useState(
    initialPartner !== null && initialOpp1 !== null && initialOpp2 !== null,
  );

  const allSelected = anyFour
    ? player1 !== null && partner !== null && opp1 !== null && opp2 !== null
    : partner !== null && opp1 !== null && opp2 !== null;

  // Auto-collapse once all players are selected; drop the answer once they aren't
  const [wasAllSelected, setWasAllSelected] = useState(allSelected);
  if (allSelected !== wasAllSelected) {
    setWasAllSelected(allSelected);
    if (allSelected) setIsCollapsed(true);
    else setAnswer(null);
  }

  // The projection for the Players chosen. An answer for anyone else isn't shown.
  const url = allSelected
    ? `/api/matchup?player1=${anyFour ? player1!.id : myPlayerId}&player2=${partner!.id}&player3=${opp1!.id}&player4=${opp2!.id}`
    : null;
  const { data, error } = (answer?.url === url && answer) || {};
  // A Projection you're not in is planned for Pro, and open to everyone during
  // early access (#88).
  const leavesYouOut = anyFour && ![player1, partner, opp1, opp2].some((p) => p?.id === myPlayerId);
  const loading = url !== null && !data && !error;

  function toggleAnyFour() {
    setAnyFour((prev) => !prev);
    setPlayer1(null);
    setPartner(null);
    setOpp1(null);
    setOpp2(null);
    setIsCollapsed(false);
  }

  // Summary line shown in the collapsed header
  const selectionSummary = allSelected
    ? anyFour
      ? `${player1!.name} / ${partner!.name}  vs  ${opp1!.name} / ${opp2!.name}`
      : `You / ${partner!.name}  vs  ${opp1!.name} / ${opp2!.name}`
    : "Tap to select players";

  useEffect(() => {
    if (!url) return;
    let cancelled = false;

    fetch(url)
      .then(async (r) => {
        if (!r.ok) {
          const body = await r.json().catch(() => ({})) as { error?: string };
          throw new Error(body.error ?? `Request failed (${r.status})`);
        }
        return r.json() as Promise<MatchupResponse>;
      })
      .then((d) => {
        if (!cancelled) setAnswer({ url, data: d });
      })
      .catch((e: Error) => {
        if (!cancelled) setAnswer({ url, error: e.message });
      });

    return () => {
      cancelled = true;
    };
  }, [url, attempt]);

  return (
    <div className="flex flex-col p-5 gap-6 pb-24">
      {/* Page header */}
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-3xl font-bold text-zinc-50">Matchup Projection</h1>
          <MetricInfoSheet metric={TERM_INFO.projection} />
        </div>
        <p className="text-sm text-zinc-500">Pick four players to see the win probability and fair-line favorite.</p>
      </div>

      {/* "Analyze any four players": for everyone since #88 */}
      <div className="card flex items-center gap-3">
        <span id={anyFourId} className="flex-1 text-sm text-zinc-300">Analyze any four players</span>
        <Switch labelledBy={anyFourId} checked={anyFour} onChange={toggleAnyFour} />
      </div>

      {/* Collapsible player selector */}
      <div className="card p-0">
        {/* Toggle header — always visible */}
        <button
          type="button"
          onClick={() => setIsCollapsed((c) => !c)}
          className="w-full flex items-center justify-between px-5 py-4"
        >
          <div className="flex flex-col items-start gap-0.5">
            <span className="text-sm font-medium uppercase tracking-widest text-zinc-500">
              Select Players
            </span>
            {isCollapsed && (
              <span className="text-base text-zinc-300">{selectionSummary}</span>
            )}
          </div>
          <Chevron open={!isCollapsed} />
        </button>

        {/* Expandable body */}
        {!isCollapsed && (
          <div className="px-5 pb-5">
            <PlayerPairSelector
              key={anyFour ? "anyFour" : "withYou"}
              recentPlayers={recentOpponents}
              anyFour={anyFour}
              initialPlayer1={player1}
              initialPartner={partner}
              initialOpp1={opp1}
              initialOpp2={opp2}
              onChange={({ player1: p1, partner: p, opp1: o1, opp2: o2 }) => {
                setPlayer1(p1);
                setPartner(p);
                setOpp1(o1);
                setOpp2(o2);
              }}
            />
          </div>
        )}
      </div>

      {/* Loading state */}
      {loading && <LoadingShape label="Working out the Projection" className="h-44 rounded-card" />}

      {/* Error state */}
      {error && (
        <Notice
          kind="error"
          title="Couldn't work out the Projection"
          actions={[
            <Button
              key="again"
              kind="secondary"
              small
              onClick={() => {
                setAnswer(null);
                setAttempt((n) => n + 1);
              }}
            >
              Try again
            </Button>,
          ]}
        >
          {error}
        </Notice>
      )}

      {/* Projection results */}
      {data && (
        <>
          {leavesYouOut && <div><ProLabel /></div>}
          <ProjectionCard
            probability={data.probability}
            moneyline={data.moneyline}
            ratingDiff={data.ratingDiff}
            confidence={data.confidence}
            minConfidence={data.minConfidence}
            volatility={data.volatility}
            momentum={data.momentum}
            expectationGap={data.expectationGap}
            expectationGapLowSample={data.expectationGapLowSample}
            players={data.players}
            myPlayerId={myPlayerId}
            footer={partner && opp1 && opp2 ? (
              <ShareButton
                player1Id={anyFour ? (player1?.id ?? myPlayerId) : myPlayerId}
                player2Id={partner.id}
                player3Id={opp1.id}
                player4Id={opp2.id}
              />
            ) : undefined}
          />
          {(() => {
            const candidates = anyFour
              ? [player1, partner, opp1, opp2]
              : [partner, opp1, opp2];
            const unclaimed = candidates.filter(
              (p): p is SlotPlayer => p !== null && p.claimed === false,
            );
            if (!canInvite || unclaimed.length === 0) return null;
            return (
              <div className="card flex flex-col gap-4">
                <p className="text-xs font-medium uppercase tracking-widest text-zinc-500">
                  Not on Vector yet
                </p>
                {unclaimed.map((p) => (
                  <div key={p.id} className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-zinc-300 truncate">{p.name}</p>
                      <p className="text-xs text-zinc-600">hasn&apos;t claimed their Player yet</p>
                    </div>
                    <div className="w-32 flex-shrink-0 flex">
                      <InviteButton
                        playerId={p.id}
                        playerName={p.name}
                        playerFirstName={p.name.split(" ")[0] ?? p.name}
                      />
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
          <HistoryCard
            history={data.history}
            record={data.record}
            avgMargin={data.avgMargin}
          />
        </>
      )}
    </div>
  );
}
