import { NextResponse } from "next/server";
import type { Ratelimit } from "@upstash/ratelimit";

/** The refusal when this Account has used up a limit, saying when to try again, or null. */
export async function overLimit(
  limiter: Pick<Ratelimit, "limit">,
  userId: string,
  reason: string,
): Promise<NextResponse | null> {
  try {
    const { success, reset } = await limiter.limit(userId);
    if (success) return null;
    const seconds = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
    const minutes = Math.ceil(seconds / 60);
    return NextResponse.json(
      {
        error: "too_many_requests",
        message: `${reason} Please try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
      },
      { status: 429, headers: { "Retry-After": String(seconds) } },
    );
  } catch {
    return null; // Upstash unavailable: fail open
  }
}
