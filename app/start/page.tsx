import StartTracking from "@/components/auth/StartTracking";
import { List, ListRow } from "@/components/List";
import { SignedOutTopBar } from "@/components/SignedOutTopBar";
import { TrophyIcon, UserIcon, type VectorIcon } from "@/components/VectorIcons";

/**
 * The Start screen (#96, #126): where anyone signed out lands. Start tracking comes first; then
 * Sign in for a returning Player, the Demo for someone only looking, how to join a Club by its
 * Join link, and who makes Vector. It fits one phone screen. Someone signed in never sees it: the
 * proxy sends them Home.
 */
export default function StartPage() {
  return (
    <div className="flex min-h-[calc(100dvh_-_var(--test-strip-height,0px))] justify-center">
      <div className="flex w-full max-w-sm flex-col">
        <SignedOutTopBar />
        <main className="flex flex-1 flex-col px-5 pb-7 pt-3">
          <h1 className="mt-3 text-title">Track your doubles games.</h1>
          <p className="mt-2.5 text-body text-sub">
            Record a Match in seconds. Ratings, Leaderboards and Podiums build as you play.
          </p>

          <div className="mt-8">
            <StartTracking />
          </div>

          <div className="mt-auto flex flex-col gap-3 pt-8">
            <List>
              <WayIn href="/sign-in" Icon={UserIcon} name="Sign in" line="Already have an Account" />
              <WayIn href="/demo" Icon={TrophyIcon} name="See the Demo" line="A Club after six months of play" />
            </List>
            <p className="text-center text-caption text-meta">Got a Club&apos;s link or QR code? Open it to join.</p>
            <p className="text-center text-caption text-meta">
              Vector is made by Vektra ·{" "}
              <a href="https://vektrahq.com" className="text-action-text hover:text-emerald-300">
                vektrahq.com
              </a>
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}

/** A row of the card at the bottom: its icon, its name and a line saying what it is. */
function WayIn({ href, Icon, name, line }: { href: string; Icon: VectorIcon; name: string; line: string }) {
  return (
    <ListRow href={href}>
      <span className="flex items-center gap-3.5">
        <Icon className="shrink-0 text-meta" />
        <span className="flex flex-col">
          <span className="text-[15px] leading-5 font-semibold text-ink">{name}</span>
          <span className="text-caption text-meta">{line}</span>
        </span>
      </span>
    </ListRow>
  );
}
