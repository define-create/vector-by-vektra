// The HTTP replies that many routes give. Services return what happened;
// routes turn it into one of these.

import { NextResponse } from "next/server";
import { NO_CLUB_YET } from "@/lib/clubs";
import type { Refusal } from "@/lib/refusal";
import { CLOSED_CLUB_REFUSAL } from "@/lib/services/closed-club";
import type { Settled } from "@/lib/services/settle-dispute";
import { takenMessage, type TagTaken } from "@/lib/services/event-record";
import { clubLimitMessage, type Starter } from "@/lib/services/start-club";

/** What a service refused, as the route answers it. */
export const refusalReply = ({ status, body }: Refusal) => NextResponse.json(body, { status });

/** The Account may not do this: not signed in as an Admin of the open Club, or not allowed. */
export const forbiddenReply = () => NextResponse.json({ error: "Forbidden" }, { status: 403 });

/** The answer to a change in a closed Club, which is read-only (#85). */
export const closedClubReply = () => refusalReply(CLOSED_CLUB_REFUSAL);

/** What a Guest is told when what they tried needs an email. */
export const emailNeededReply = (message: string) =>
  NextResponse.json({ error: "email_needed", message }, { status: 403 });

/** The answer to a change an Account in no Club can't make yet: its first Match starts its Club (#83). */
export const noClubReply = () => NextResponse.json({ error: "no_club", message: NO_CLUB_YET }, { status: 409 });

/** The Account has started as many Clubs as it may. */
export const clubLimitReply = (account: Starter) =>
  NextResponse.json({ error: "club_limit", message: clubLimitMessage(account) }, { status: 403 });

/**
 * What a route answers for TagTaken. On Enter Match the Event is the chip at
 * the top, far from the message, so that screen's reply says where to go.
 */
export const tagTakenReply = (err: TagTaken, nextStep?: string) =>
  NextResponse.json({ error: "tag_taken", message: takenMessage(err.eventName, nextStep) }, { status: 409 });

/** A Dispute settled, or why not. */
export const settledReply = (settled: Settled) =>
  settled.ok ? NextResponse.json(settled) : refusalReply(settled.refusal);
