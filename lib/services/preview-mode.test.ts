/**
 * Unit tests for getNewPlayerState: who sees the labelled examples.
 */

jest.mock("@/lib/db", () => ({
  prisma: {
    player: {
      findFirst: jest.fn(),
    },
  },
}));

import { prisma } from "@/lib/db";
import { getNewPlayerState, DEMO_PREVIEW_MATCH_THRESHOLD } from "./preview-mode";

const mockFindFirst = prisma.player.findFirst as jest.Mock;

beforeEach(() => {
  mockFindFirst.mockReset();
});

describe("getNewPlayerState: isNew", () => {
  it("returns true for an Account with no Player yet: it's a new Player too (#71)", async () => {
    mockFindFirst.mockResolvedValueOnce(null);
    const result = (await getNewPlayerState("user-1")).isNew;
    expect(result).toBe(true);
  });

  it("returns false when match count is at the threshold", async () => {
    mockFindFirst.mockResolvedValueOnce({
      _count: { matchParticipants: DEMO_PREVIEW_MATCH_THRESHOLD },
    });
    const result = (await getNewPlayerState("user-1")).isNew;
    expect(result).toBe(false);
  });

  it("returns false when match count is above the threshold", async () => {
    mockFindFirst.mockResolvedValueOnce({
      _count: { matchParticipants: DEMO_PREVIEW_MATCH_THRESHOLD + 10 },
    });
    const result = (await getNewPlayerState("user-1")).isNew;
    expect(result).toBe(false);
  });

  it("returns true for a brand-new player with zero matches", async () => {
    mockFindFirst.mockResolvedValueOnce({
      _count: { matchParticipants: 0 },
    });
    const result = (await getNewPlayerState("user-1")).isNew;
    expect(result).toBe(true);
  });

  it("returns true for a player below the threshold (e.g. 4 matches)", async () => {
    mockFindFirst.mockResolvedValueOnce({
      _count: { matchParticipants: DEMO_PREVIEW_MATCH_THRESHOLD - 1 },
    });
    const result = (await getNewPlayerState("user-1")).isNew;
    expect(result).toBe(true);
  });

  it("filters to non-soft-deleted players via deletedAt: null", async () => {
    mockFindFirst.mockResolvedValueOnce({
      _count: { matchParticipants: 0 },
    });
    (await getNewPlayerState("user-1")).isNew;
    expect(mockFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user-1", deletedAt: null },
      }),
    );
  });

  it("only counts non-voided matches", async () => {
    mockFindFirst.mockResolvedValueOnce({
      _count: { matchParticipants: 0 },
    });
    (await getNewPlayerState("user-1")).isNew;
    const call = mockFindFirst.mock.calls[0][0];
    expect(call.select._count.select.matchParticipants.where).toEqual({
      match: { voidedAt: null },
    });
  });
});

describe("getNewPlayerState (#71)", () => {
  it("tells Home whether there's a Player and how many Matches count", async () => {
    mockFindFirst.mockResolvedValueOnce({ id: "player-1", displayName: "Riley", _count: { matchParticipants: 3 } });
    expect(await getNewPlayerState("user-1")).toEqual({ isNew: true, hasPlayer: true, matchCount: 3, displayName: "Riley" });

    mockFindFirst.mockResolvedValueOnce(null);
    expect(await getNewPlayerState("user-1")).toEqual({ isNew: true, hasPlayer: false, matchCount: 0, displayName: null });

    mockFindFirst.mockResolvedValueOnce({ id: "player-1", displayName: "Riley", _count: { matchParticipants: 5 } });
    expect(await getNewPlayerState("user-1")).toEqual({ isNew: false, hasPlayer: true, matchCount: 5, displayName: "Riley" });
  });

  it("counts only Matches that aren't Void", async () => {
    mockFindFirst.mockResolvedValueOnce({ id: "player-1", _count: { matchParticipants: 0 } });
    await getNewPlayerState("user-1");
    expect(mockFindFirst.mock.calls[0][0].select._count.select.matchParticipants).toEqual({
      where: { match: { voidedAt: null } },
    });
  });
});
