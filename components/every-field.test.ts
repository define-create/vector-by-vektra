/**
 * Every screen outside Enter Match draws its fields, pickers and on/off settings with the shared
 * pieces (#119, docs/design.md), and no screen lets an input go below 16px on a phone, where iOS
 * would zoom in. Admin waits for its own review.
 */

import { classesWritten, elementsIn, fromRoot, isEnterMatch, screenFiles } from "@/lib/testing/screen-files";

const LEFT_OUT = [/^app\/admin\//, /^components\/admin\//];

/** Inputs that aren't fields, each with its own job. */
const NOT_FIELDS = new Map([
  // Six boxes, one digit each, for an emailed code.
  ["components/auth/CodeBoxes.tsx", "a code's boxes"],
  // A Game's two scores, coloured by who won, between − and + buttons.
  ["components/enter/GameScoreInput.tsx", "a Game's score boxes"],
]);

const files = screenFiles()
  .filter((file) => !LEFT_OUT.some((out) => out.test(fromRoot(file))))
  .filter((file) => !isEnterMatch(file));

it("draws every field with the shared field, search field, picker or box for longer words", () => {
  const found = files
    .filter((file) => !["components/Field.tsx", ...NOT_FIELDS.keys()].includes(fromRoot(file)))
    .flatMap((file) =>
      elementsIn(file)
        .filter((el) => ["input", "select", "textarea"].includes(el.tag))
        .map((el) => `${el.where} its own ${el.tag}`),
    );
  expect(found).toEqual([]);
});

it("names each input that isn't a field, since it has no label above it", () => {
  const found = files
    .filter((file) => NOT_FIELDS.has(fromRoot(file)))
    .flatMap((file) =>
      elementsIn(file)
        .filter((el) => ["input", "select", "textarea"].includes(el.tag))
        .filter((el) => !el.attribute("aria-label") && !el.attribute("aria-labelledby"))
        .map((el) => `${el.where} an unnamed ${el.tag}`),
    );
  expect(found).toEqual([]);
});

it("makes every on/off setting a switch", () => {
  const found = files
    .filter((file) => fromRoot(file) !== "components/Switch.tsx")
    .flatMap((file) =>
      elementsIn(file)
        .filter((el) => el.attribute("role") === "switch" || el.attribute("type") === "checkbox" || el.attribute("type") === "radio")
        .map((el) => `${el.where} its own on/off`),
    );
  expect(found).toEqual([]);
});

it("never makes an input's words smaller than 16px on a phone", () => {
  // The phones' lift to 16px (globals.css) gives way only to a size marked important: !text-sm or text-sm!.
  const found = screenFiles().flatMap((file) =>
    classesWritten(file)
      .filter(({ cls }) => /^!text-|^text-.+!$/.test(cls))
      .map(({ cls, where }) => `${where} ${cls}`),
  );
  expect(found).toEqual([]);
});
