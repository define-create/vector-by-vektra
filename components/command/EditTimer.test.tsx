import { formatCountdown } from "./EditTimer";

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

describe("formatCountdown", () => {
  it("shows hours and minutes while more than an hour is left", () => {
    expect(formatCountdown(3 * HOUR + 42 * MINUTE + 10_000)).toBe("Editable for 3h 42m");
  });

  it("shows minutes and seconds in the last hour", () => {
    expect(formatCountdown(42 * MINUTE + 5_000)).toBe("Editable for 42:05");
  });

  it("is Locked once the Club Day is over", () => {
    expect(formatCountdown(0)).toBe("Locked");
  });
});
