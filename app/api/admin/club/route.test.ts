/**
 * @jest-environment node
 *
 * An Admin renames the open Club (#84), only until its link is first
 * shared. Made-up names only.
 */

jest.mock("@/lib/admin-access", () => ({ signedInAdmin: jest.fn() }));
jest.mock("@/lib/db", () => ({ prisma: { club: { updateMany: jest.fn() } } }));

import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { signedInAdmin } from "@/lib/admin-access";
import { ALREADY_SHARED, PATCH } from "./route";

const rename = (body: unknown) =>
  PATCH(
    new NextRequest("http://localhost/api/admin/club", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(signedInAdmin).mockResolvedValue({ userId: "u-alex", clubId: "club-alex", vectorTeam: false, closed: false });
  jest.mocked(prisma.club.updateMany).mockResolvedValue({ count: 1 } as never);
});

it("renames the open Club, with its spaces tidied", async () => {
  const res = await rename({ name: "  Harbour   Paddlers " });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ clubName: "Harbour Paddlers" });
  expect(prisma.club.updateMany).toHaveBeenCalledWith({
    where: { id: "club-alex", joinLinkSharedAt: null },
    data: { name: "Harbour Paddlers" },
  });
});

it("refuses once the link was shared", async () => {
  jest.mocked(prisma.club.updateMany).mockResolvedValue({ count: 0 } as never);
  const res = await rename({ name: "Harbour Paddlers" });
  expect(res.status).toBe(409);
  expect((await res.json()).error).toBe(ALREADY_SHARED);
});

it.each([[""], ["   "], ["x".repeat(61)], [42]])("refuses a name it can't use: %p", async (name) => {
  const res = await rename({ name });
  expect(res.status).toBe(400);
  expect((await res.json()).error).toBe("Enter the Club's name, up to 60 characters.");
  expect(prisma.club.updateMany).not.toHaveBeenCalled();
});

it("is for the Club's Admins only", async () => {
  jest.mocked(signedInAdmin).mockResolvedValue(null);
  expect((await rename({ name: "Harbour Paddlers" })).status).toBe(403);
  expect(prisma.club.updateMany).not.toHaveBeenCalled();
});
