// Readable words (docs/design.md): words are never smaller than 13px, labels never smaller than
// 12px, and words are zinc-400 or brighter. zinc-600 stays only on a disabled control.
//
// The check reads every screen and component, and the helpers beside them. The two share
// pictures are left out: the image generator draws them 1200px wide, with their own sizes.

import path from "path";
import { codeFiles, fromRoot, ROOT } from "@/lib/testing/screen-files";
import { unreadableIn } from "@/lib/testing/readable-words";

/** The share pictures, drawn by the image generator, outside the rule. */
const SHARE_PICTURES = /^app\/api\/og\//;

const checked = codeFiles().filter((file) => !SHARE_PICTURES.test(fromRoot(file)));

/** The places allowed to break the rule, each with its reason. A place is its file and what it writes. */
const EXCEPTIONS: { file: string; written: string; reason: string }[] = [
  {
    file: "components/nav/HeaderBar.tsx",
    written: "Wordmark size={12}",
    reason: "The muted wordmark above the Club's name in the header is 12px, a step below the 13px wordmark alone, so the Club's name leads.",
  },
];

const isException = (where: string, written: string) =>
  EXCEPTIONS.some((e) => where.startsWith(`${e.file}:`) && written === e.written);

const found = checked.flatMap(unreadableIn);

describe("readable words", () => {
  it("names each mistake by file and line, and lets a disabled control keep zinc-600", () => {
    const sample = path.join(ROOT, "lib", "testing", "readable-words-sample.tsx");
    expect(unreadableIn(sample).map(({ where, written }) => `${where} ${written}`)).toEqual([
      "lib/testing/readable-words-sample.tsx:9 text-xs",
      "lib/testing/readable-words-sample.tsx:10 text-[11px]",
      "lib/testing/readable-words-sample.tsx:11 text-zinc-500",
      "lib/testing/readable-words-sample.tsx:12 placeholder:text-zinc-600",
      "lib/testing/readable-words-sample.tsx:14 fontSize: 10",
      "lib/testing/readable-words-sample.tsx:15 Wordmark size={12}",
    ]);
  });

  it("reads the whole app, leaving out only the two share pictures", () => {
    const left = codeFiles().filter((file) => !checked.includes(file)).map(fromRoot).sort();
    expect(left).toEqual(["app/api/og/matchup/route.tsx", "app/api/og/podium/[token]/route.tsx"]);
  });

  it("finds no words smaller than 13px, or in zinc-500 or zinc-600, outside the exceptions", () => {
    const breaks = found.filter(({ where, written }) => !isException(where, written)).map(({ where, written }) => `${where} ${written}`);
    expect(breaks).toEqual([]);
  });

  it("lists only exceptions the app still has", () => {
    const stale = EXCEPTIONS.filter((e) => !found.some(({ where, written }) => isException(where, written) && where.startsWith(`${e.file}:`)));
    expect(stale).toEqual([]);
  });
});
