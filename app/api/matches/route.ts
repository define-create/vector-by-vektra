import { type NextRequest, NextResponse, after } from "next/server";
import { revalidateTag } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { findOrCreateShadowPlayer } from "@/lib/services/players";
import { computeMatchFingerprint } from "@/lib/services/matchFingerprint";
import {
  EARLIER_MATCH_SELECT,
  describeEarlierMatch,
  findProbableDuplicate,
  type EarlierMatch,
  type ProbableDuplicate,
} from "@/lib/services/duplicates";
import { runRecompute } from "@/lib/services/recompute";
import { correctionWindowEnd } from "@/lib/correction-window";
import { redis, counterKey } from "@/lib/rate-limit";
import { sendFlagNotification } from "@/lib/email";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface GameInput {
  gameOrder: number;
  team1Score: number;
  team2Score: number;
}

interface CreateMatchBody {
  matchDate: string; // ISO datetime string
  adminMode?: boolean; // when true, admin is entering on behalf of all players
  team1Player1Id?: string; // admin mode: explicit team 1 player 1
  team1Player1Name?: string; // admin mode: explicit team 1 player 1 (shadow)
  partnerId?: string;
  partnerName?: string;
  opponent1Id?: string;
  opponent1Name?: string;
  opponent2Id?: string;
  opponent2Name?: string;
  outcome: "win" | "loss"; // team 1's perspective
  games: GameInput[];
  tag?: string; // optional event/league label
  force?: boolean; // bypass duplicate check
}

/** 409 naming the earlier Match, so the screen can say who recorded it and when. */
function duplicateResponse(existing: ProbableDuplicate) {
  return NextResponse.json(
    { error: "duplicate_match", existingMatchId: existing.id, existing },
    { status: 409 },
  );
}

// ---------------------------------------------------------------------------
// POST /api/matches
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: CreateMatchBody;
  try {
    body = (await req.json()) as CreateMatchBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // Admin mode requires admin role
  if (body.adminMode === true && session.user.role !== "admin") {
    return NextResponse.json(
      { error: "Admin mode requires admin role" },
      { status: 403 },
    );
  }

  // Validate matchDate
  const matchDate = new Date(body.matchDate);
  if (isNaN(matchDate.getTime())) {
    return NextResponse.json({ error: "Invalid matchDate" }, { status: 400 });
  }

  // Admin mode: validate team1Player1
  if (body.adminMode && !body.team1Player1Id && !body.team1Player1Name) {
    return NextResponse.json(
      { error: "team1Player1Id or team1Player1Name is required in admin mode" },
      { status: 400 },
    );
  }

  // Validate partner
  if (!body.partnerId && !body.partnerName) {
    return NextResponse.json(
      { error: "Partner is required (partnerId or partnerName)" },
      { status: 400 },
    );
  }

  // Validate opponents
  if (!body.opponent1Id && !body.opponent1Name) {
    return NextResponse.json(
      { error: "Opponent 1 is required (opponent1Id or opponent1Name)" },
      { status: 400 },
    );
  }
  if (!body.opponent2Id && !body.opponent2Name) {
    return NextResponse.json(
      { error: "Opponent 2 is required (opponent2Id or opponent2Name)" },
      { status: 400 },
    );
  }

  // Validate outcome
  if (body.outcome !== "win" && body.outcome !== "loss") {
    return NextResponse.json(
      { error: "outcome must be 'win' or 'loss'" },
      { status: 400 },
    );
  }

  // Validate games
  if (!Array.isArray(body.games) || body.games.length === 0) {
    return NextResponse.json(
      { error: "At least one game is required" },
      { status: 400 },
    );
  }
  for (const g of body.games) {
    if (
      typeof g.gameOrder !== "number" ||
      typeof g.team1Score !== "number" ||
      typeof g.team2Score !== "number"
    ) {
      return NextResponse.json(
        { error: "Each game must have gameOrder, team1Score, team2Score (numbers)" },
        { status: 400 },
      );
    }
  }

  try {
    // ---------------------------------------------------------------------------
    // Resolve Team 1 Player 1
    // ---------------------------------------------------------------------------
    let team1P1;

    if (body.adminMode) {
      // Admin mode: explicit player provided — skip session user resolution
      if (body.team1Player1Id) {
        team1P1 = await prisma.player.findUnique({ where: { id: body.team1Player1Id } });
        if (!team1P1) {
          return NextResponse.json({ error: "Team 1 Player 1 not found" }, { status: 404 });
        }
      } else {
        team1P1 = await findOrCreateShadowPlayer(body.team1Player1Name!, prisma);
      }
    } else {
      // Normal mode: session user is team 1 player 1 (auto-created if no player record)
      const userRecord = await prisma.user.findUnique({
        where: { id: session.user.id },
        include: { player: true },
      });
      if (!userRecord) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }
      let myPlayer = userRecord.player;
      if (!myPlayer) {
        myPlayer = await prisma.player.create({
          data: {
            userId: session.user.id,
            displayName: userRecord.displayName,
            claimed: true,
            claimedAt: new Date(),
            trustTier: userRecord.emailVerifiedAt ? "verified_email" : "unverified",
            rating: 1000,
          },
        });
      }
      team1P1 = myPlayer;
    }

    // Resolve partner (team 1 player 2)
    let partnerPlayer;
    if (body.partnerId) {
      partnerPlayer = await prisma.player.findUnique({
        where: { id: body.partnerId },
      });
      if (!partnerPlayer) {
        return NextResponse.json(
          { error: "Partner player not found" },
          { status: 404 },
        );
      }
    } else {
      partnerPlayer = await findOrCreateShadowPlayer(body.partnerName!, prisma);
    }

    // Resolve opponents
    let opp1Player;
    if (body.opponent1Id) {
      opp1Player = await prisma.player.findUnique({
        where: { id: body.opponent1Id },
      });
      if (!opp1Player) {
        return NextResponse.json(
          { error: "Opponent 1 player not found" },
          { status: 404 },
        );
      }
    } else {
      opp1Player = await findOrCreateShadowPlayer(body.opponent1Name!, prisma);
    }

    let opp2Player;
    if (body.opponent2Id) {
      opp2Player = await prisma.player.findUnique({
        where: { id: body.opponent2Id },
      });
      if (!opp2Player) {
        return NextResponse.json(
          { error: "Opponent 2 player not found" },
          { status: 404 },
        );
      }
    } else {
      opp2Player = await findOrCreateShadowPlayer(body.opponent2Name!, prisma);
    }

    // Guard: all four players must be distinct
    const playerIds = [team1P1.id, partnerPlayer.id, opp1Player.id, opp2Player.id];
    if (new Set(playerIds).size !== 4) {
      return NextResponse.json(
        { error: "All four players in a match must be distinct" },
        { status: 400 },
      );
    }

    // Sanitize tag
    const tag = typeof body.tag === "string" ? (body.tag.trim().replace(/\s+/g, " ") || null) : null;

    // ---------------------------------------------------------------------------
    // Probable duplicate check (lib/services/duplicates.ts). `force` skips it
    // and stores no fingerprint, so a Match kept on purpose never blocks another.
    // ---------------------------------------------------------------------------
    let matchFingerprint: string | null = null;

    if (!body.force) {
      const team1: [string, string] = [team1P1.id, partnerPlayer.id];
      const team2: [string, string] = [opp1Player.id, opp2Player.id];
      const duplicate = await findProbableDuplicate(
        prisma,
        { team1, team2, games: body.games, matchDate, event: tag },
        session.user.id,
      );
      if (duplicate) return duplicateResponse(duplicate);

      matchFingerprint = computeMatchFingerprint(team1, team2, matchDate, body.games);
    }

    // Create match + participants + games in a transaction
    let match!: Awaited<ReturnType<typeof prisma.match.create>>;
    try {
    match = await prisma.$transaction(async (tx) => {
      const created = await tx.match.create({
        data: {
          enteredByUserId: session.user.id,
          matchDate,
          tag,
          dataSource: "manual",
          fingerprint: matchFingerprint,
        },
      });

      // Team 1: player 1 + partner
      await tx.matchParticipant.createMany({
        data: [
          { matchId: created.id, playerId: team1P1.id, team: 1 },
          { matchId: created.id, playerId: partnerPlayer.id, team: 1 },
        ],
      });

      // Team 2: two opponents
      await tx.matchParticipant.createMany({
        data: [
          { matchId: created.id, playerId: opp1Player.id, team: 2 },
          { matchId: created.id, playerId: opp2Player.id, team: 2 },
        ],
      });

      // Games
      await tx.game.createMany({
        data: body.games.map((g) => ({
          matchId: created.id,
          gameOrder: g.gameOrder,
          team1Score: g.team1Score,
          team2Score: g.team2Score,
        })),
      });

      return created;
    });
    } catch (err: unknown) {
      const prismaErr = err as { code?: string; meta?: { target?: string[] } };
      if (prismaErr?.code === "P2002" && prismaErr?.meta?.target?.includes("fingerprint")) {
        // A simultaneous save of the same Match took the fingerprint first.
        const conflicting = (await prisma.match.findFirst({
          where: { fingerprint: matchFingerprint, voidedAt: null },
          select: EARLIER_MATCH_SELECT,
        })) as EarlierMatch | null;
        if (conflicting) return duplicateResponse(describeEarlierMatch(conflicting, session.user.id));
        return NextResponse.json(
          { error: "duplicate_match", existingMatchId: null },
          { status: 409 }
        );
      }
      throw err;
    }

    // Anomaly detection — skip for admin users
    if (session.user.role !== "admin") {
      try {
        const anomalyKey = counterKey(`match-anomaly:${session.user.id}`);
        const count = await redis.incr(anomalyKey);
        if (count === 1) {
          await redis.expire(anomalyKey, 3600);
        }

        if (count > 10) {
          await prisma.match.update({
            where: { id: match.id },
            data: { flaggedAt: new Date(), flagReason: "anomaly:high_volume" },
          });

          const notifKey = counterKey(`flag-notif:${session.user.id}`);
          const alreadyNotified = await redis.exists(notifKey);
          if (!alreadyNotified) {
            const admins = await prisma.user.findMany({
              where: { role: "admin" },
              select: { email: true },
            });
            const user = await prisma.user.findUnique({
              where: { id: session.user.id },
              select: { handle: true, displayName: true },
            });
            if (admins.length > 0 && user) {
              await sendFlagNotification({
                flaggedUserHandle: user.handle,
                flaggedUserDisplayName: user.displayName,
                matchId: match.id,
                matchDate: match.matchDate,
                matchCountInWindow: count,
                adminEmails: admins.map((a) => a.email),
              });
            }
            await redis.set(notifKey, "1", { ex: 3600 });
          }
        }
      } catch (err) {
        console.error("[POST /api/matches] Anomaly detection error (non-fatal):", err);
      }
    }

    const editExpiresAt = correctionWindowEnd(match.createdAt);

    // Invalidate cached screens for all four players (skip shadow profiles:
    // userId === null). Done now, so the new Match shows straight away, and
    // again once the recalculation below has updated the Ratings.
    const involvedPlayers = [team1P1, partnerPlayer, opp1Player, opp2Player];
    const refreshCachedScreens = () => {
      for (const player of involvedPlayers) {
        if (player.userId) {
          revalidateTag(`command-data:${player.userId}`, "default");
        }
      }
      revalidateTag("command-data", "default");
      if (tag) {
        revalidateTag("event", "default");
      }
    };
    refreshCachedScreens();

    // Ratings are recalculated after the response is sent, so saving doesn't
    // wait for them (#29). runRecompute's concurrency guard and the nightly
    // run still cover a recalculation that is deferred or fails.
    after(async () => {
      try {
        const result = await runRecompute("admin", "auto: new match", matchDate);
        if (result.ratingsDeferred) {
          console.warn(
            `[POST /api/matches] Rating recalculation for match ${match.id} deferred: another run is in progress. The nightly run will catch up.`,
          );
        }
      } catch (err) {
        console.error(`[POST /api/matches] Rating recalculation failed for match ${match.id}:`, err);
      }
      refreshCachedScreens();
    });

    return NextResponse.json(
      {
        ok: true,
        match: {
          id: match.id,
          matchDate: match.matchDate,
          createdAt: match.createdAt,
          editExpiresAt,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("[POST /api/matches] Error:", error);
    return NextResponse.json({ error: "Failed to create match" }, { status: 500 });
  }
}
