/**
 * Every screen outside Enter Match shows its messages one way (#120, docs/design.md): notices,
 * empty screens, toasts and loading shapes come from the shared pieces. Admin waits for its own
 * review, and the Enter tab's other screens (Edit Match) wait for Match round 2. The test-site strip
 * and the Demo banner stay as they are, and the closed-Club line under the header is the Club
 * switcher ticket's.
 */

import fs from "fs";
import { elementsIn, fromRoot, isEnterMatch, screenFiles } from "@/lib/testing/screen-files";

const LEFT_OUT = [
  /^app\/admin\//,
  /^components\/admin\//,
  /^components\/enter\//,
  /^app\/\(tabs\)\/enter\//,
  /^components\/TestSiteStrip\.tsx$/,
  /^components\/demo\/DemoFrame\.tsx$/,
];
/** The shared pieces themselves, and the field's own problem line (#119). */
const SHARED = new Set(["components/Notice.tsx", "components/Toast.tsx", "components/Field.tsx", "components/auth/CodeBoxes.tsx"]);

const files = screenFiles()
  .filter((file) => !LEFT_OUT.some((out) => out.test(fromRoot(file))))
  .filter((file) => !isEnterMatch(file))
  .filter((file) => !SHARED.has(fromRoot(file)));

const COLOURS = "(amber|rose|red|emerald|green|yellow|orange|sky|blue)";
const tinted = (c: string) => new RegExp(`^bg-${COLOURS}-\\d+(/.+)?$`).test(c);
const colouredEdge = (c: string) => new RegExp(`^border(-[trblxy])?-${COLOURS}-`).test(c);
/** Square-ish corners: a box, not a pill. A Status tag is a pill. */
const boxCorners = (c: string) => /^rounded(-(t|b|l|r))?(-(sm|md|lg|xl|2xl|3xl|control|card))?$/.test(c);

it("draws no message box of its own: a notice is the shared notice", () => {
  const found = files.flatMap((file) =>
    elementsIn(file)
      .filter(
        (el) =>
          (el.classes.some(boxCorners) && el.classes.some((c) => tinted(c) || colouredEdge(c))) ||
          (el.classes.includes("card") && el.classes.some((c) => new RegExp(`^text-${COLOURS}-\\d+$`).test(c))),
      )
      .map((el) => `${el.where} its own message box`),
  );
  expect(found).toEqual([]);
});

it("shows no problem as a red line of its own: an action's error is an Error notice", () => {
  const found = files.flatMap((file) =>
    elementsIn(file)
      .filter((el) => el.tag === "p" || el.tag === "div" || el.attribute("role") === "alert")
      .filter((el) => el.attribute("role") === "alert" || el.classes.some((c) => /^text-(rose|red)-\d+$/.test(c)))
      .filter((el) => !el.classes.includes("rounded-full")) // a round W or L mark, not a problem
      .map((el) => `${el.where} its own problem line`),
  );
  expect(found).toEqual([]);
});

/** A file's code, for the scans of words. */
const textOf = (file: string) => fs.readFileSync(file, "utf8");
const linesWith = (pattern: RegExp) =>
  files.flatMap((file) =>
    textOf(file)
      .split("\n")
      .flatMap((line, i) => (pattern.test(line) ? [`${fromRoot(file)}:${i + 1}`] : [])),
  );

it("has no OK button: a notice with nothing to do has a close button", () => {
  const found = files.flatMap((file) => {
    const text = textOf(file);
    return />\s*(OK|Okay|Got it)\s*</.test(text) ? [fromRoot(file)] : [];
  });
  expect(found).toEqual([]);
});

it("shows grey row shapes while a list loads, not the word Loading", () => {
  expect(linesWith(/>\s*Loading(…|\.\.\.)?\s*<|^\s*Loading(…|\.\.\.)\s*$/)).toEqual([]);
});

it("says what will appear in an empty list, not just that there's nothing yet", () => {
  // "No Matches yet" on its own; an empty screen's Headline is its title, and words follow it.
  expect(linesWith(/>\s*No [^<{]+ yet\.?\s*<|^\s*No [\w ]+ yet\.?\s*$/)).toEqual([]);
});

it("confirms a copy with the toast, not by changing the button's words", () => {
  expect(linesWith(/\bcopied\s*\?/)).toEqual([]);
});
