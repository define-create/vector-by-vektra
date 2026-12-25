/**
 * Every Admin route checks the Club's roles itself (#77): the session's role is
 * only a hint, a few minutes old at most, and an Admin of one Club is refused
 * in another. Each handler under app/api/admin is found on disk, so a new
 * route is covered without being listed here. Every name is made up.
 */

import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";

jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("@/lib/auth", () => ({ authOptions: {} }));
jest.mock("@/lib/db", () => ({ prisma: {} }));

import { getServerSession } from "next-auth";
import { prisma } from "@/lib/db";
import { clubRoleTable, openClubTable, withAccountReads } from "@/lib/testing/club-role-table";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

function routeFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(full);
    return entry.name === "route.ts" ? [full] : [];
  });
}

const handlers = routeFiles(__dirname).flatMap((file) => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require(file) as Record<string, unknown>;
  const route = path.relative(__dirname, path.dirname(file)).split(path.sep).join("/");
  return METHODS.filter((m) => typeof mod[m] === "function").map(
    (m) => [`${m} /api/admin/${route}`, mod[m] as (req: NextRequest, ctx: unknown) => Promise<Response>] as const,
  );
});

beforeEach(() => {
  // Reese runs another Club; nobody holds a role in the Founders Club but Alex.
  Object.assign(prisma, {
    clubRole: clubRoleTable([
      { userId: "u-alex", role: "admin" },
      { userId: "u-reese", role: "admin", clubId: "club-riverside" },
    ]), club: openClubTable(), user: withAccountReads(prisma.user),
  });
});

it("finds the Admin routes", () => {
  expect(handlers.length).toBeGreaterThan(20);
});

describe.each([
  ["an Admin of another Club", "u-reese"],
  ["an Account whose Admin role was removed, still holding a session that says admin", "u-former"],
])("refuses %s", (_who, userId) => {
  it.each(handlers)("%s", async (_name, handler) => {
    jest.mocked(getServerSession).mockResolvedValue({ user: { id: userId, role: "admin" } } as never);
    const req = new NextRequest("http://localhost/api/admin/x?q=a&tag=a&userId=u-alex&role=admin", {
      method: "POST",
      body: "{}",
    });

    const res = await handler(req, { params: Promise.resolve({ id: "x" }) });

    // The recompute route answers 401: it also takes the nightly job's secret.
    expect([401, 403]).toContain(res.status);
  });
});
