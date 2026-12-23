/**
 * The sign-in service (#54): the one place that checks an emailed code and a
 * password. The database is a small in-memory stand-in. Every name is made up.
 */

import bcrypt from "bcryptjs";

type Row = Record<string, unknown> & { id: string };

const db = {
  users: [] as Row[],
  codes: [] as Row[],
};

function matches(row: Row, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([k, v]) => {
    if (v && typeof v === "object" && !(v instanceof Date)) {
      const cond = v as Record<string, unknown>;
      if ("equals" in cond) {
        return String(row[k]).toLowerCase() === String(cond.equals).toLowerCase();
      }
      if ("gt" in cond) return (row[k] as Date) > (cond.gt as Date);
      if ("gte" in cond) return (row[k] as number) >= (cond.gte as number);
      if ("lt" in cond) return (row[k] as number) < (cond.lt as number);
      return false;
    }
    return row[k] === v;
  });
}

jest.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findFirst: jest.fn(async ({ where }) => db.users.find((u) => matches(u, where)) ?? null),
      findUnique: jest.fn(async ({ where }) => db.users.find((u) => matches(u, where)) ?? null),
      update: jest.fn(async ({ where, data }) => {
        const u = db.users.find((x) => x.id === where.id)!;
        Object.assign(u, data);
        return u;
      }),
    },
    emailCode: {
      create: jest.fn(async ({ data }) => {
        const row = { id: `code-${db.codes.length + 1}`, wrongTries: 0, usedAt: null, ...data };
        db.codes.push(row);
        return row;
      }),
      updateMany: jest.fn(async ({ where, data }) => {
        const rows = db.codes.filter((c) => matches(c, where));
        for (const r of rows) {
          for (const [k, v] of Object.entries(data)) {
            r[k] = v && typeof v === "object" && "increment" in (v as object)
              ? (r[k] as number) + (v as { increment: number }).increment
              : v;
          }
        }
        return { count: rows.length };
      }),
      findFirst: jest.fn(async ({ where }) => {
        const rows = db.codes.filter((c) => matches(c, where));
        return rows[rows.length - 1] ?? null;
      }),
    },
  },
}));

import { checkEmailCode, checkPassword, issueEmailCode } from "./sign-in";

const NOW = new Date("2026-12-23T18:00:00Z");

function addUser(email: string, more: Partial<Row> = {}) {
  const user: Row = {
    id: `user-${db.users.length + 1}`,
    email,
    displayName: email.split("@")[0],
    role: "user",
    emailVerifiedAt: new Date("2026-01-01"),
    passwordHash: bcrypt.hashSync("correct horse", 4),
    ...more,
  };
  db.users.push(user);
  return user;
}

beforeEach(() => {
  db.users = [];
  db.codes = [];
  jest.useFakeTimers({ now: NOW, doNotFake: ["nextTick", "setImmediate"] });
});

afterEach(() => jest.useRealTimers());

describe("an emailed code", () => {
  it("signs in the Account with that email", async () => {
    const riley = addUser("riley@example.com");
    const { code } = await issueEmailCode("riley@example.com", "sign_in");

    expect(code).toMatch(/^\d{6}$/);
    expect(await checkEmailCode("riley@example.com", code)).toMatchObject({ id: riley.id, email: "riley@example.com" });
  });

  it("ignores case and spaces in the email", async () => {
    const riley = addUser("Riley@Example.com");
    const { code } = await issueEmailCode("  riley@example.COM ", "sign_in");

    expect(await checkEmailCode("RILEY@example.com", code)).toMatchObject({ id: riley.id });
  });

  it("works only once", async () => {
    addUser("riley@example.com");
    const { code } = await issueEmailCode("riley@example.com", "sign_in");

    expect(await checkEmailCode("riley@example.com", code)).not.toBeNull();
    expect(await checkEmailCode("riley@example.com", code)).toBeNull();
  });

  it("stops working after 15 minutes", async () => {
    addUser("riley@example.com");
    const { code } = await issueEmailCode("riley@example.com", "sign_in");

    jest.setSystemTime(new Date(NOW.getTime() + 15 * 60_000 + 1));
    expect(await checkEmailCode("riley@example.com", code)).toBeNull();
  });

  it("doesn't work for another email", async () => {
    addUser("riley@example.com");
    addUser("casey@example.com");
    const { code } = await issueEmailCode("riley@example.com", "sign_in");

    expect(await checkEmailCode("casey@example.com", code)).toBeNull();
  });

  it("is ended by the fifth wrong code, so even the right one then fails", async () => {
    addUser("riley@example.com");
    const { code } = await issueEmailCode("riley@example.com", "sign_in");
    const wrong = code === "000000" ? "111111" : "000000";

    for (let i = 0; i < 4; i++) expect(await checkEmailCode("riley@example.com", wrong)).toBeNull();
    expect(await checkEmailCode("riley@example.com", code)).not.toBeNull();

    const next = await issueEmailCode("riley@example.com", "sign_in");
    for (let i = 0; i < 5; i++) expect(await checkEmailCode("riley@example.com", wrong)).toBeNull();
    expect(await checkEmailCode("riley@example.com", next.code)).toBeNull();
  });

  it("allows only five tries, even when the guesses arrive all at once", async () => {
    addUser("riley@example.com");
    const { code } = await issueEmailCode("riley@example.com", "sign_in");
    const wrong = code === "000000" ? "111111" : "000000";

    const results = await Promise.all([
      ...Array.from({ length: 5 }, () => checkEmailCode("riley@example.com", wrong)),
      checkEmailCode("riley@example.com", code),
    ]);
    expect(results.every((r) => r === null)).toBe(true);
  });

  it("is replaced by a newer code for the same email", async () => {
    addUser("riley@example.com");
    const first = await issueEmailCode("riley@example.com", "sign_in");
    const second = await issueEmailCode("riley@example.com", "sign_in");

    expect(await checkEmailCode("riley@example.com", first.code)).toBeNull();
    expect(await checkEmailCode("riley@example.com", second.code)).not.toBeNull();
  });

  it("verifies an email that was never verified", async () => {
    const riley = addUser("riley@example.com", { emailVerifiedAt: null });
    const { code } = await issueEmailCode("riley@example.com", "sign_in");

    await checkEmailCode("riley@example.com", code);
    expect(riley.emailVerifiedAt).toEqual(NOW);
  });

  it("signs nobody in for an email with no Account", async () => {
    const { code } = await issueEmailCode("nobody@example.com", "sign_in");
    expect(await checkEmailCode("nobody@example.com", code)).toBeNull();
  });

  it("can't be used to sign in when it was sent to add an email", async () => {
    addUser("riley@example.com");
    const { code } = await issueEmailCode("riley@example.com", "add_email");
    expect(await checkEmailCode("riley@example.com", code)).toBeNull();
  });
});

describe("a password", () => {
  it("signs in with the right password, as today", async () => {
    const casey = addUser("casey@example.com");
    expect(await checkPassword("casey@example.com", "correct horse")).toMatchObject({ id: casey.id });
  });

  it("refuses a wrong password or an unknown email", async () => {
    addUser("casey@example.com");
    expect(await checkPassword("casey@example.com", "wrong")).toBeNull();
    expect(await checkPassword("nobody@example.com", "correct horse")).toBeNull();
  });
});
