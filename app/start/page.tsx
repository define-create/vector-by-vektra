import Link from "next/link";
import StartTracking from "@/components/auth/StartTracking";

/**
 * The Start screen (#96): where anyone signed out lands. Start tracking comes
 * first; then how to join a Club by its Join link, Sign in for a returning
 * Player, and vektrahq.com for someone only looking. Someone signed in never
 * sees it: the proxy sends them Home.
 */
export default function StartPage() {
  return (
    <div className="min-h-screen flex justify-center px-6">
      <div className="w-full max-w-sm min-h-screen flex flex-col pt-16 pb-7">
        <p className="text-sm font-bold tracking-[0.12em] text-emerald-400">VECTOR</p>
        <h1 className="mt-7 text-3xl font-semibold leading-tight">Track your doubles games.</h1>
        <p className="mt-3 text-base text-zinc-400">
          Record a Match in seconds. Ratings, Leaderboards and Podiums build as you play.
        </p>

        <div className="mt-9">
          <StartTracking />
        </div>

        <div className="flex-1" />

        <div className="mt-10 flex flex-col gap-3.5 border-t border-zinc-800 pt-5 text-sm text-zinc-400">
          <p>Got a Club&apos;s link or QR code? Open it to join.</p>
          <p>
            Already have an Account?{" "}
            <Link href="/sign-in" className="font-medium text-zinc-300 hover:text-white">
              Sign in
            </Link>
          </p>
          <p>
            What is Vector?{" "}
            <a href="https://vektrahq.com" className="text-zinc-300 hover:text-white">
              vektrahq.com
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
