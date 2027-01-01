// Readable words (docs/design.md): words are never smaller than 13px, labels never smaller than
// 12px, and words are zinc-400 or brighter. zinc-600 stays only on a disabled control.
//
// The check that keeps words readable (#125) reads every screen and component, and the helpers
// beside them. The two share pictures are left out: the image generator draws them 1200px wide,
// with their own sizes.

import path from "path";
import { codeFiles, fromRoot, ROOT } from "@/lib/testing/screen-files";
import { unreadableIn, type Unreadable } from "@/lib/testing/readable-words";

/** The share pictures, drawn by the image generator, outside the rule. */
const SHARE_PICTURES = /^app\/api\/og\//;

const checked = codeFiles().filter((file) => !SHARE_PICTURES.test(fromRoot(file)));

type Exception = { file: string; written: string; reason: string };

/** The places allowed to break the rule, each with its reason. Each is its file and what it writes there, once. */
const EXCEPTIONS: Exception[] = [
  {
    file: "components/nav/HeaderBar.tsx",
    written: "Wordmark size={12}",
    reason: "The muted wordmark above the Club's name in the header is 12px, a step below the 13px wordmark alone, so the Club's name leads.",
  },
];

const allows = (exception: Exception, place: Unreadable) => place.where.startsWith(`${exception.file}:`) && place.written === exception.written;

const found = checked.flatMap(unreadableIn);

/** A place as a test lists it: "file:line what". */
const listed = ({ where, written }: Unreadable) => `${where} ${written}`;

describe("readable words", () => {
  it("names each mistake by file and line, and lets a disabled control keep zinc-600", () => {
    const sample = path.join(ROOT, "lib", "testing", "readable-words-sample.tsx");
    expect(unreadableIn(sample).map(listed)).toEqual([
      "lib/testing/readable-words-sample.tsx:9 text-xs",
      "lib/testing/readable-words-sample.tsx:10 text-[11px]",
      "lib/testing/readable-words-sample.tsx:11 text-[12px]",
      "lib/testing/readable-words-sample.tsx:12 text-[0.7rem]",
      "lib/testing/readable-words-sample.tsx:13 text-xs/5",
      "lib/testing/readable-words-sample.tsx:14 text-zinc-500",
      "lib/testing/readable-words-sample.tsx:15 text-zinc-600",
      "lib/testing/readable-words-sample.tsx:16 text-disabled",
      "lib/testing/readable-words-sample.tsx:17 placeholder:text-zinc-600",
      "lib/testing/readable-words-sample.tsx:23 #71717a",
      "lib/testing/readable-words-sample.tsx:19 fontSize: 10",
      "lib/testing/readable-words-sample.tsx:20 fontSize: \"11px\"",
      "lib/testing/readable-words-sample.tsx:22 fontSize={10}",
      "lib/testing/readable-words-sample.tsx:25 Wordmark size={12}",
    ]);
  });

  it("reads the whole app, leaving out only the two share pictures", () => {
    const leftOut = codeFiles().filter((file) => !checked.includes(file)).map(fromRoot).sort();
    expect(leftOut).toEqual(["app/api/og/matchup/route.tsx", "app/api/og/podium/[token]/route.tsx"]);
  });

  it("finds no words smaller than 13px, or in zinc-500 or zinc-600, outside the exceptions", () => {
    const breaks = found.filter((place) => !EXCEPTIONS.some((exception) => allows(exception, place))).map(listed);
    expect(breaks).toEqual([]);
  });

  it("lists only exceptions the app has, each allowing one place", () => {
    const notOnce = EXCEPTIONS.filter((exception) => found.filter((place) => allows(exception, place)).length !== 1);
    expect(notOnce).toEqual([]);
  });
});
