import { nameKey, normaliseName } from "./name-key";

describe("nameKey", () => {
  it.each([
    ["case", "SAT Social"],
    ["inner spaces", "Sat   Social"],
    ["leading and trailing spaces", "  Sat Social "],
    ["tabs and non-breaking spaces", "Sat\t\u00a0Social\u00a0"],
  ])("ignores %s", (_label, name) => {
    expect(nameKey(name)).toBe("sat social");
  });

  it("tells different names apart", () => {
    expect(nameKey("SatSocial")).not.toBe(nameKey("Sat Social"));
  });
});

describe("normaliseName", () => {
  it("tidies spaces and keeps the case", () => {
    expect(normaliseName("  Sat   Social ")).toBe("Sat Social");
  });
});
