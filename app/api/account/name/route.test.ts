/**
 * A new Account gives its name once (#56). Every name is made up.
 */

import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: { user: { update: jest.fn() } } }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { PATCH } from "./route";

const update = prisma.user.update as jest.Mock;

const give = (body: unknown) =>
  PATCH(
    new NextRequest("http://localhost/api/account/name", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1", role: "user" } } as never);
  update.mockResolvedValue({});
});

it("saves the Account's name, tidied", async () => {
  const res = await give({ name: "  Jordan   Lee " });
  expect(res.status).toBe(200);
  expect(update).toHaveBeenCalledWith({ where: { id: "user-1" }, data: { displayName: "Jordan Lee" } });
});

it.each([{}, { name: "" }, { name: "   " }, { name: 42 }, { name: "x".repeat(51) }])(
  "refuses a missing or unusable name: %p",
  async (body) => {
    const res = await give(body);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Enter a nickname, up to 50 characters.");
    expect(update).not.toHaveBeenCalled();
  },
);

it("needs a signed-in Account", async () => {
  jest.mocked(getServerSession).mockResolvedValue(null);
  expect((await give({ name: "Jordan" })).status).toBe(401);
});
