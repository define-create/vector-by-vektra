/**
 * Every screen outside Enter Match draws its cards, sheets and corners one way (#117,
 * docs/design.md). Admin waits for its own review, and the Club menu is a menu, not a sheet.
 */

import { classesWritten, elementsIn, fromRoot, isEnterMatch, screenFiles } from "@/lib/testing/screen-files";

const LEFT_OUT = [/^app\/admin\//, /^components\/admin\//, /^components\/nav\/ClubSwitcher\.tsx$/];

const files = screenFiles()
  .filter((file) => !LEFT_OUT.some((out) => out.test(fromRoot(file))))
  .filter((file) => !isEnterMatch(file));

/** A corner class and its size: rounded-xl is "xl", rounded-t-sheet is "sheet", rounded alone is "". */
const CORNER = /^rounded(?:-(?:t|r|b|l|s|e|tl|tr|br|bl|ss|se|es|ee))?(?:-(.+))?$/;
const sizeOf = (cls: string) => CORNER.exec(cls)?.[1] ?? "";

/** The four corner sizes, each with one job; the 10px corners of a Small button; the segmented control's 13px track and 10px segments. */
const CORNER_SIZES = new Set(["control", "card", "sheet", "full", "none"]);
const SIZES_ALSO = new Map([
  ["components/Button.tsx", new Set(["[10px]"])],
  ["components/Segmented.tsx", new Set(["[13px]", "[10px]"])],
]);

it("uses only the four corner sizes: 12px controls, 16px cards, 24px sheets and full pills", () => {
  const found = files.flatMap((file) =>
    classesWritten(file)
      .filter(({ cls }) => CORNER.test(cls))
      .filter(({ cls }) => !CORNER_SIZES.has(sizeOf(cls)) && !SIZES_ALSO.get(fromRoot(file))?.has(sizeOf(cls)))
      .map(({ cls, where }) => `${where} ${cls}`),
  );
  expect(found).toEqual([]);
});

const CONTROLS = new Set(["input", "textarea", "select", "button", "Button", "ButtonLink", "img", "svg"]);
/** Corners bigger than a control's: a card's, or a hand-drawn card's 12px, 16px or 24px. */
const cornered = (classes: string[]) => classes.some((c) => CORNER.test(c) && /^(xl|2xl|3xl|card)$/.test(sizeOf(c)));
/** A dark grey fill: zinc-800, 900 or 950 at any strength, the card colour, or a dark colour by its code. */
const cardFill = (classes: string[]) => classes.some((c) => /^bg-(zinc-(800|900|950)|card|\[#[0-9a-f]{6}\])(\/.+)?$/i.test(c));
/** A grey or white edge. A coloured edge is a notice's, not a card's. */
const edge = (classes: string[]) =>
  classes.some((c) => /^border(-[trblxy])?$/.test(c)) &&
  !classes.some((c) => /^border(-[trblxy])?-(amber|emerald|rose|red|green|yellow|sky|blue)-/.test(c));
/** Loading shapes are the grey stand-ins for what is loading (#120), not cards. */
const isLoading = (file: string) => /\/(loading|skeletons)\.tsx$/.test(fromRoot(file));

it("draws every card with the one card style", () => {
  const found = files.filter((file) => !isLoading(file)).flatMap((file) =>
    elementsIn(file)
      .filter((el) => !CONTROLS.has(el.tag) && !el.classes.includes("card"))
      .filter((el) => cornered(el.classes) && (cardFill(el.classes) || edge(el.classes)))
      .map((el) => `${el.where} its own card`),
  );
  expect(found).toEqual([]);
});

it("gives a card no fill, edge or corners of its own", () => {
  const own = (c: string) => /^(bg-|border(-[trblxy])?($|-)|rounded)/.test(c);
  const found = files.flatMap((file) =>
    elementsIn(file)
      .filter((el) => el.classes.includes("card"))
      .filter((el) => el.classes.some(own))
      .map((el) => `${el.where} ${el.classes.filter(own).join(" ")}`),
  );
  expect(found).toEqual([]);
});

it("opens every sheet and pop-up as the one sheet", () => {
  const found = files
    .filter((file) => fromRoot(file) !== "components/BottomSheet.tsx")
    .flatMap((file) =>
      elementsIn(file)
        .filter((el) => el.attribute("role") === "dialog" || el.attribute("role") === "alertdialog" || el.attribute("aria-modal")
          || (el.classes.includes("fixed") && el.classes.includes("inset-0")))
        .map((el) => `${el.where} its own sheet or pop-up`),
    );
  expect(found).toEqual([]);
});
