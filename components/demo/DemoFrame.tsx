import { CLUB_NAME_CLASS, HeaderBar } from "@/components/nav/HeaderBar";
import BottomNav from "@/components/nav/BottomNav";
import { ButtonLink } from "@/components/Button";
import { DemoTag } from "./DemoTag";

/**
 * Every Demo screen looks like the app (#74, #132): the app's header with the invented Club and
 * the Demo tag where Profile would be (no gear, no Profile), a strip saying nothing is saved, and
 * the app's tab bar. Home and Stats stay in the Demo; Match opens Start.
 */
export function DemoFrame({
  clubName,
  tab,
  children,
}: {
  clubName: string;
  /** The open tab: Home, or Stats for Match Stats, Matchup and Events. */
  tab: "home" | "stats";
  children: React.ReactNode;
}) {
  return (
    // One screen tall, as the app's tabs, less the test-site strip when there is one.
    <div className="flex h-[calc(100dvh_-_var(--test-strip-height,0px))] flex-col overflow-hidden">
      {/* The tag is wider than Profile, so it sits 8px nearer the edge to stay clear of a long name. */}
      <HeaderBar
        club={<span className={CLUB_NAME_CLASS}>{clubName}</span>}
        right={
          <span className="-mr-2">
            <DemoTag />
          </span>
        }
      />
      <div className="mx-auto w-full max-w-xl shrink-0 px-3">
        <div className="flex min-h-11 items-center justify-between gap-2.5 rounded-control bg-warn/12 pl-3.5 pr-1.5">
          <p className="text-small text-zinc-200">
            <b className="font-semibold text-warn">Demo</b> · nothing here is saved
          </p>
          <ButtonLink kind="quiet" small href="/start">
            Start tracking
          </ButtonLink>
        </div>
      </div>
      <main className="mx-auto w-full min-w-0 max-w-xl flex-1 overflow-x-hidden overflow-y-auto pb-tab-rise">{children}</main>
      <BottomNav links={{ home: "/demo", stats: "/demo/stats", match: "/start" }} open={tab} />
    </div>
  );
}
