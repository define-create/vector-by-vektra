/** @jest-environment node */
import { typeHint } from "./type-hint";

it.each([
  ["", "me & Partner defeated Player3 & Player4 11-7"],
  ["me &", " Partner defeated Player3 & Player4 11-7"],
  ["me & Blake beat ", " Player3 & Player4 11-7"],
  ["me & Blake beat Casey and", " Player4 11-7"],
  ["me & Blake beat Casey and Drew 11-7", ""],
  ["me & Blake beat Casey and Drew 11-7\n", "me & Partner defeated Player3 & Player4 11-7"],
  ["me & Blake beat Casey and Drew 11-7\nme & Blake lost to ", " Player3 & Player4 11-7"],
])("after “%s” shows what's left of the last line", (text, hint) => {
  expect(typeHint(text, "me")).toBe(hint);
});

it("starts with two Players when recording for Others", () => {
  expect(typeHint("", "others")).toBe("Player1 & Player2 defeated Player3 & Player4 11-7");
});
