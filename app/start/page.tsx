import StartTracking from "@/components/auth/StartTracking";
import { List, ListRow } from "@/components/List";
import { SignedOutPage } from "@/components/SignedOutPage";
import { TrophyIcon, UserIcon, type VectorIcon } from "@/components/VectorIcons";

/**
 * The Start screen (#96, #126): where anyone signed out lands. Start tracking comes first; then
 * Sign in for a returning Player, the Demo for someone only looking, how to join a Club by its
 * Join link, and who makes Vector. It fits one phone screen. Someone signed in never sees it: the
 * proxy sends them Home.
 */
export default function StartPage() {
  return (
    <SignedOutPage
      title="Track your doubles games."
      line="Record a Match in seconds. Ratings, Leaderboards and Podiums build as you play."
      otherWaysIn={
        <>
          <List>
            <CardRow href="/sign-in" Icon={UserIcon} name="Sign in" line="Already have an Account" />
            <CardRow href="/demo" Icon={TrophyIcon} name="See the Demo" line="A Club after six months of play" />
          </List>
          <p className="text-center text-caption text-meta">Got a Club&apos;s link or QR code? Open it to join.</p>
          <p className="text-center text-caption text-meta">
            Vector is made by Vektra ·{" "}
            <a href="https://vektrahq.com" className="text-action-text">
              vektrahq.com
            </a>
          </p>
        </>
      }
    >
      <StartTracking />
    </SignedOutPage>
  );
}

/** A row of the card at the bottom: its icon, its name and a line saying what it is. */
function CardRow({ href, Icon, name, line }: { href: string; Icon: VectorIcon; name: string; line: string }) {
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
