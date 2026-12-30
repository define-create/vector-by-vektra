// Readable words (docs/design.md): words are never smaller than 13px, labels never smaller than
// 12px, and words are zinc-400 or brighter. zinc-600 stays only on a disabled control.
//
// The batches so far cover Start, signing in, Invite and Join, and the pages a link opens (#122),
// and Profile, Badges, invites and the parts every screen shares (#121), with the pieces they are
// built from. The other batches widen the list until it is the whole app.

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
];

const files = screenFiles().filter((file) => IN_THIS_BATCH.some((pattern) => pattern.test(fromRoot(file))));

/** Each place in this batch that writes a class breaking the rule, as "file:line class". */
const placesThat = (breaks: (cls: string, written: string) => boolean) =>
  files.flatMap((file) => classesWritten(file).filter(({ cls, written }) => breaks(cls, written)).map(({ written, where }) => `${where} ${written}`));

/** 12px is for section labels only, and they are written text-label. */
const tooSmall = (cls: string) => cls === "text-xs" || /^text-\[(9|10|11|12)px\]$/.test(cls);
/** zinc-500 or zinc-600 words, at any opacity; zinc-600 may stay on a disabled control. */
const tooFaint = (cls: string, written: string) => /^text-zinc-(500|600)(\/\d+)?$/.test(cls) && !(/^text-zinc-600/.test(cls) && written.startsWith("disabled:"));

describe("readable words: the batches so far", () => {
  it("covers every screen in the batches", () => {
    const covered = files.map(fromRoot);
    for (const screen of [
      "app/start/page.tsx", "app/invite/[token]/page.tsx", "app/s/[token]/page.tsx", "app/p/[token]/page.tsx", "app/match/[id]/page.tsx", "components/events/Podium.tsx",
      "app/(tabs)/profile/page.tsx", "components/players/BadgesHeld.tsx", "components/players/PlayerBadges.tsx", "components/players/InviteButton.tsx",
      "components/BottomSheet.tsx", "components/nav/BottomNav.tsx", "components/nav/HeaderBar.tsx", "components/ProLabel.tsx", "components/TestSiteStrip.tsx",
      "components/match/Scoreboard.tsx", "components/nav/TabPage.tsx", "components/match/DisputeNotice.tsx",
    ]) {
      expect(covered).toContain(screen);
    }
  });

  it("writes no words smaller than 13px: text-xs goes, and so do 9, 10, 11 and 12px", () => {
    expect(placesThat(tooSmall)).toEqual([]);
  });

  it("writes no words in zinc-500 or zinc-600, except zinc-600 on a disabled control", () => {
    expect(placesThat(tooFaint)).toEqual([]);
  });
});
