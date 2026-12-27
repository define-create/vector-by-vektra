import { NextResponse } from "next/server";
import type { Ratelimit } from "@upstash/ratelimit";

/**
 * The refusal when this Account hasn't `count` left of a limit, saying when to try again, or null.
 * Each of the `count` uses is counted, so a save of 6 Matches uses 6.
 */
export async function overLimit(
  limiter: Pick<Ratelimit, "limit" | "getRemaining">,
  userId: string,
  reason: string,
  count = 1,
): Promise<NextResponse | null> {
  try {
    // Checked before counting: Upstash counts a try even when it refuses it, and would then
    // refuse a smaller save that still fits.
    const left = await limiter.getRemaining(userId);
    if (left.remaining < count) return refusal(left.reset, tooMany(reason, count, left));
    const { success, reset } = await limiter.limit(userId, { rate: count });
    return success ? null : refusal(reset, `${reason} ${tryAgain(reset)}`);
  } catch {
    return null; // Upstash unavailable: fail open
  }
}

function tooMany(reason: string, count: number, left: { remaining: number; limit: number; reset: number }): string {
  if (count > left.limit) return `You can record at most ${left.limit} Matches an hour, and this is ${count}.`;
  if (left.remaining > 0 && count > 1) {
    return `These ${count} Matches are more than the ${left.remaining} you can still record this hour. ${tryAgain(left.reset)}`;
  }
  return `${reason} ${tryAgain(left.reset)}`;
}

function waitSeconds(reset: number): number {
  return Math.max(1, Math.ceil((reset - Date.now()) / 1000));
}

function tryAgain(reset: number): string {
  const minutes = Math.ceil(waitSeconds(reset) / 60);
  return `Please try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

function refusal(reset: number, message: string): NextResponse {
  return NextResponse.json(
    { error: "too_many_requests", message },
    { status: 429, headers: { "Retry-After": String(waitSeconds(reset)) } },
  );
}
