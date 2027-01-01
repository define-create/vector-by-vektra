// Readable words (docs/design.md): words are never smaller than 13px, labels never smaller than
// 12px, and words are zinc-400 or brighter. zinc-600 stays only on a disabled control.
//
// The batches so far cover Start, signing in, Invite and Join, and the pages a link opens (#122),
// Profile, Badges, invites and the parts every screen shares (#121), and Match, Stats and Demo
// (#123), with the pieces they are built from, and Admin (#124). The check that keeps words
// readable (#125) widens the list to the whole app.

import { classesWritten, fromRoot, screenFiles } from "@/lib/testing/screen-files";

const IN_THIS_BATCH = [
  /^app\/start\//,
  /^app\/welcome\//,
  /^app\/\(tabs\)\/free-forever\//,
  /^app\/sign-in\//,
  /^app\/register\//,
  /^app\/forgot-password\//,
  /^app\/reset-password\//,
  /^app\/resend-verification\//,
  /^app\/invite\//,
  /^app\/join\//,
  /^app\/s\//,
  /^app\/p\//,
  /^app\/match\//,
  /^components\/auth\//,
  /^components\/events\/(SharedPodium|Podium)\.tsx$/,
  /^components\/(Button|Field|List|Notice|Wordmark)\.tsx$/,
  // #121: Profile and its sheets, Badges and invites, and the parts every screen shares.
  /^app\/\(tabs\)\/profile\//,
  /^app\/(\(tabs\)\/)?layout\.tsx$/,
  /^components\/command\/(DisplayNameEdit|MetricInfoSheet)\.tsx$/,
  /^components\/auth\/GuestEmailSheet\.tsx$/,
  /^components\/players\//,
  /^components\/nav\//,
  /^components\/(BottomSheet|Toast|PreviewBanner|ProLabel|StatusTag|TestSiteStrip|WinLossMark|Chip|Segmented|Switch|EmptyScreen|LoadingRows|SignedOutPage|TopBar)\.tsx$/,
  // #135: a Match's page and its scoreboard. #136: its Dispute notice, and accepting a Dispute.
  /^components\/match\//,
  /^components\/disputes\/(useAcceptDispute\.ts|AcceptProblems\.tsx)$/,
  // #123: Match (Enter Match and its sheets, editing a Match, opening a Dispute), Stats (Match
  // Stats, Matchup and its projection, Events, the Podium and Leaderboards) and Demo. Also Set up,
  // the New Player home's links and the Edit timer, which no other batch covers.
  /^app\/\(tabs\)\/(enter|stats|matchups|trajectory|setup)\//,
  /^app\/demo\//,
  /^components\/(enter|disputes|events|stats|matchups|trajectory|demo)\//,
  /^components\/command\/(EditTimer|ExampleTag|PlayerSetup)\.tsx$/,
  /^components\/new-player\/links\.tsx$/,
  // #124: every Admin page, and the Edit a Match, Recompute and Club merge pieces they open.
  /^app\/admin\//,
  /^components\/admin\//,
];

const files = screenFiles().filter((file) => IN_THIS_BATCH.some((pattern) => pattern.test(fromRoot(file))));

/** Each place in this batch that writes a class breaking the rule, as "file:line class". */
const placesThat = (breaks: (cls: string, written: string) => boolean) =>
  files.flatMap((file) => classesWritten(file).filter(({ cls, written }) => breaks(cls, written)).map(({ written, where }) => `${where} ${written}`));

/** 12px is for section labels only, and they are written text-label. */
const tooSmall = (cls: string) => cls === "text-xs" || /^text-\[(9|10|11|12)px\]$/.test(cls);
/** zinc-500 or zinc-600 words, at any opacity, placeholders too; zinc-600 may stay on a disabled control. */
const tooFaint = (cls: string, written: string) =>
  /^(text|placeholder)-zinc-(500|600)(\/\d+)?$/.test(cls) && !(/^text-zinc-600/.test(cls) && written.startsWith("disabled:"));

describe("readable words: the batches so far", () => {
  it("covers every screen in the batches", () => {
    const covered = files.map(fromRoot);
    for (const screen of [
      "app/start/page.tsx", "app/invite/[token]/page.tsx", "app/s/[token]/page.tsx", "app/p/[token]/page.tsx", "app/match/[id]/page.tsx", "components/events/Podium.tsx",
      "app/(tabs)/profile/page.tsx", "components/players/BadgesHeld.tsx", "components/players/PlayerBadges.tsx", "components/players/InviteButton.tsx",
      "components/BottomSheet.tsx", "components/nav/BottomNav.tsx", "components/nav/HeaderBar.tsx", "components/ProLabel.tsx", "components/TestSiteStrip.tsx",
      "components/match/Scoreboard.tsx", "components/nav/TabPage.tsx", "components/match/DisputeNotice.tsx",
      "app/(tabs)/enter/page.tsx", "components/enter/match/MatchCard.tsx", "components/enter/EditMatchClient.tsx", "app/(tabs)/enter/dispute/[id]/page.tsx",
      "components/stats/StatsTabView.tsx", "components/matchups/ProjectionCard.tsx", "components/trajectory/RatingChart.tsx", "components/events/LeaderboardTable.tsx",
      "components/demo/DemoHome.tsx", "app/demo/page.tsx", "components/command/PlayerSetup.tsx", "components/new-player/links.tsx",
      "app/admin/layout.tsx", "app/admin/page.tsx", "app/admin/club/page.tsx", "app/admin/players/page.tsx", "app/admin/matches/page.tsx",
      "app/admin/tags/page.tsx", "app/admin/tournament/page.tsx", "app/admin/roles/page.tsx", "app/admin/honours/page.tsx",
      "app/admin/disputes/page.tsx", "app/admin/recorded-twice/page.tsx", "app/admin/merge-requests/page.tsx", "app/admin/recompute/page.tsx",
      "app/admin/join-link/page.tsx", "app/admin/audit/page.tsx", "components/admin/EditMatchModal.tsx", "components/admin/RecomputeModal.tsx",
      "components/admin/ClubMergeSection.tsx", "app/admin/disputes/AdjustDispute.tsx", "components/admin/AdminPill.tsx",
    ]) {
      expect(covered).toContain(screen);
    }
  });

  it("writes no words smaller than 13px: text-xs goes, and so do 9, 10, 11 and 12px", () => {
    expect(placesThat(tooSmall)).toEqual([]);
  });

  it("writes no words or placeholders in zinc-500 or zinc-600, except zinc-600 on a disabled control", () => {
    expect(placesThat(tooFaint)).toEqual([]);
  });
});
