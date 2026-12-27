import { getToken } from "next-auth/jwt";
import { type NextRequest, NextResponse } from "next/server";
import { authMutationLimiter, signInLimiter } from "@/lib/rate-limit";
import { environment } from "@/lib/environment";
import { GUEST_COOKIE } from "@/lib/guests";
import { HOME, START_SCREEN } from "@/lib/after-sign-in";

// Paths that don't require authentication, each with everything under it
const PUBLIC_PATHS = [
  START_SCREEN, // where anyone signed out lands (#96)
  "/sign-in",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/resend-verification",
  "/api/auth",
  "/s", // shared Projections
  "/p", // shared Podiums (#106)
  "/api/share",
  "/api/og", // their preview images, fetched by messaging apps
  "/invite",
  "/api/invite",
  "/join", // a Club's join link (#59)
  "/api/join",
  "/demo", // the public demo, invented data only (#74)
  "/api/start", // "Start tracking your games" (#83)
];

const AUTH_MUTATION_PATHS = new Set([
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
  "/api/auth/resend-verification",
  "/api/auth/email-code",
  "/api/join", // makes a Guest, so limited like making an Account (#60)
  "/api/account/email/code", // a Guest adding an email: sends a code (#63)
  "/api/account/email", // and checks it
  "/api/start", // makes a Guest, like joining (#83)
]);

/** Opening an Invite can make a Guest (#67), so it's limited the same way. */
const INVITE_CLAIM = /^\/api\/invite\/[^/]+\/claim$/;

function isAuthMutation(pathname: string): boolean {
  return AUTH_MUTATION_PATHS.has(pathname) || INVITE_CLAIM.test(pathname);
}

function isPublic(pathname: string): boolean {
  // Outside production, crawlers must be able to read "Disallow: /".
  // Production is unchanged: there, /robots.txt still needs a session.
  if (pathname === "/robots.txt" && !environment.isProduction) return true;
  // Whole path segments only.
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** A Guest whose session ended is signed back in silently, then goes to `next` (#60). */
function guestReturn(req: NextRequest, next: string) {
  const back = new URL("/sign-in/guest", req.url);
  back.searchParams.set("next", next);
  return NextResponse.redirect(back);
}

function rateLimitedResponse(reset: number) {
  return new NextResponse("Too many requests", {
    status: 429,
    headers: { "Retry-After": String(Math.ceil((reset - Date.now()) / 1000)) },
  });
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const method = req.method;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";

  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });

  // --- Rate limiting ---

  // Auth mutations: forgot-password, reset-password, resend-verification, email-code, join, starting, adding an email, opening an Invite
  if (isAuthMutation(pathname)) {
    try {
      const { success, reset } = await authMutationLimiter.limit(ip);
      if (!success) return rateLimitedResponse(reset);
    } catch { /* Upstash unavailable — fail open */ }
  }

  // NextAuth sign-in handler (POST to any /api/auth/* route)
  if (pathname.startsWith("/api/auth") && method === "POST") {
    try {
      const { success, reset } = await signInLimiter.limit(ip);
      if (!success) return rateLimitedResponse(reset);
    } catch { /* Upstash unavailable — fail open */ }
  }

  // Saving Matches is limited in app/api/matches/route.ts, per Account.

  // --- Auth / role checks ---

  // Admin UI routes — a first check on the session's Admin hint, read from the
  // Club's roles at sign-in and every few minutes after (#77). The screens and
  // routes check the Club's roles themselves.
  if (pathname.startsWith("/admin")) {
    if (!token) return NextResponse.redirect(new URL(START_SCREEN, req.url));
    if (token.role !== "admin") return NextResponse.redirect(new URL(HOME, req.url));
    return NextResponse.next();
  }

  // Admin API routes — the same first check on the hint, 403 otherwise.
  // Exception: also accept requests authenticated via CRON_SECRET so the
  // Vercel cron job (which has no user session) can reach /api/admin/recompute.
  if (pathname.startsWith("/api/admin")) {
    const cronSecret = req.headers.get("x-cron-secret");
    if (cronSecret && cronSecret === process.env.CRON_SECRET) {
      return NextResponse.next();
    }
    if (!token || token.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.next();
  }

  // The Start screen is only for someone signed out: anyone signed in goes
  // Home, and a Guest whose session ended is signed back in, then goes Home,
  // unless its device has just forgotten it.
  if (pathname === START_SCREEN) {
    if (token) return NextResponse.redirect(new URL(HOME, req.url));
    if (req.cookies.has(GUEST_COOKIE) && req.nextUrl.searchParams.get("guest") !== "ended") {
      return guestReturn(req, HOME);
    }
    return NextResponse.next();
  }

  // Allow public paths through without a session
  if (isPublic(pathname)) {
    return NextResponse.next();
  }

  const isPage = !pathname.startsWith("/api");

  // All other routes require authentication. A Guest whose session ended is
  // signed back in silently from its device's cookie, then returned (#60).
  if (!token) {
    if (isPage && req.cookies.has(GUEST_COOKIE)) {
      return guestReturn(req, `${pathname}${req.nextUrl.search}`);
    }
    return NextResponse.redirect(new URL(START_SCREEN, req.url));
  }

  // An Account made by its first code sign-in is asked for its name once (#56).
  if (token.askForName && isPage && pathname !== "/welcome") {
    return NextResponse.redirect(new URL("/welcome", req.url));
  }

  return NextResponse.next();
}

export const config = {
  // Run on all paths except Next.js internals and static files
  matcher: ["/((?!_next/static|_next/image|favicon.ico|fonts/).*)"],
};
