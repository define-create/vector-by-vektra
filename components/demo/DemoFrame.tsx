import Link from "next/link";
import { HeaderBar } from "@/components/nav/HeaderBar";
import { DemoTag } from "./DemoTag";

const TABS = [
  { key: "home", label: "Home", href: "/demo" },
  { key: "leaderboards", label: "Leaderboards", href: "/demo/leaderboards" },
  { key: "stats", label: "Stats", href: "/demo/stats" },
  { key: "matchup", label: "Matchup", href: "/demo/matchup" },
] as const;

/**
 * Every demo screen (#74): the invented Club's name, "Demo", a banner saying
 * nothing is saved, and the way back to sign in. There's nothing to record,
 * dispute or claim, so the app's own header and tabs aren't here.
 */
export function DemoFrame({
  clubName,
  active,
  children,
}: {
  clubName: string;
  active: (typeof TABS)[number]["key"];
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen">
      {/* The app's header (#114), with the Demo tag where Profile would be: no gear, no Profile.
          The tag is wider than Profile, so it sits 8px nearer the edge to stay clear of a long name. */}
      <HeaderBar
        club={<span className="block max-w-full truncate text-headline text-ink">{clubName}</span>}
        right={
          <span className="-mr-2">
            <DemoTag />
          </span>
        }
      />

      <div className="mx-auto w-full max-w-xl">
        <div className="mx-4 mt-2 rounded-card bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 flex items-start gap-3">
          <span className="text-amber-400 text-base leading-none mt-0.5">✦</span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-amber-100 leading-tight">Demo</p>
            <p className="text-xs text-amber-200/70 leading-snug mt-0.5">
              An invented Club after six months of play. Nothing you do here is saved.
            </p>
          </div>
        </div>

        <nav aria-label="Demo screens" className="flex flex-wrap gap-2 px-5 pt-4">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={t.href}
              aria-current={t.key === active ? "page" : undefined}
              className={`rounded-full px-3 py-1.5 text-sm font-medium ${
                t.key === active ? "bg-zinc-100 text-zinc-900" : "bg-zinc-800 text-zinc-300"
              }`}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        <main>{children}</main>

        <footer className="px-5 pb-10 pt-4 text-center text-sm text-zinc-500">
          <p>To use Vector with your group, ask someone in it for their Club&apos;s link.</p>
          <p className="mt-2">
            Already playing?{" "}
            <Link href="/sign-in" className="text-zinc-300 hover:text-white">
              Sign in
            </Link>
          </p>
        </footer>
      </div>
    </div>
  );
}
