import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { environment } from "@/lib/environment";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

// Export redis instance for raw counter operations (anomaly detection, notif dedup).
// Build their keys with counterKey, so environments never share a counter.
export { redis };
export const counterKey = environment.counterKey;

// ephemeralCache short-circuits the Redis call when the same Edge instance
// already knows a key is under the limit — reduces latency and Redis usage.

export const authMutationLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, "60 s"),
  ephemeralCache: new Map(),
  prefix: counterKey("rl:auth-mutation"),
});

export const signInLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, "60 s"),
  ephemeralCache: new Map(),
  prefix: counterKey("rl:sign-in"),
});

// Saves on POST /api/matches. Most Accounts: 20 per hour hard cap
export const matchEntryLimiterUser = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(20, "60 m"),
  ephemeralCache: new Map(),
  prefix: counterKey("rl:match-entry-user"),
});

// Admins and Scorekeepers: effectively unrestricted (500/hr)
export const matchEntryLimiterTrusted = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(500, "60 m"),
  ephemeralCache: new Map(),
  prefix: counterKey("rl:match-entry-admin"),
});

// Reading typed results with the AI service: 40 per hour per Account
export const readingLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(40, "60 m"),
  ephemeralCache: new Map(),
  prefix: counterKey("rl:reading"),
});

// Feedback: 3 per 10 minutes per user (anti-spam)
export const feedbackLimiter = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(3, "10 m"),
  ephemeralCache: new Map(),
  prefix: counterKey("rl:feedback"),
});
