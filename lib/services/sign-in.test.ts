/**
 * The sign-in service (#54, #55, #56, #60): the one place that checks an
 * emailed code or link, a Guest's device secret and a password. The database
 * is a small in-memory stand-in. Every name is made up.
 */

import bcrypt from "bcryptjs";

type Row = Record<string, unknown> & { id: string };

const db = {
  users: [] as Row[],
  codes: [] as Row[],
  /** Club roles (#77). */
  clubRoles: [] as Row[],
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
      if ("not" in cond) return row[k] !== cond.not && row[k] !== undefined;
      return false;
    }
    return row[k] === v;
  });
}

jest.mock("@/lib/db", () => ({
  prisma: {
    user: {
      findFirst: jest.fn(async ({ where }) => db.users.find((u) => matches(u, where)) ?? null),
      // With the Account's roles, which the open Club reads (#83).
      findUnique: jest.fn(async ({ where }) => {
        const u = db.users.find((x) => matches(x, where));
        return u ? { ...u, clubRoles: db.clubRoles.filter((r) => r.userId === u.id) } : null;
      }),
      update: jest.fn(async ({ where, data }) => {
        const u = db.users.find((x) => x.id === where.id)!;
        Object.assign(u, data);
        return u;
      }),
      create: jest.fn(async ({ data }) => {
        if (db.users.some((u) => u.email === data.email)) throw new Error("Unique constraint failed on email");
        const row: Row = { id: `user-${db.users.length + 1}`, role: "user", emailVerifiedAt: null, guestSince: null, retiredAt: null, ...data };
        db.users.push(row);
        return row;
      }),
    },
    clubRole: {
      count: jest.fn(async ({ where }) => db.clubRoles.filter((r) => matches(r, where)).length),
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

import { checkEmailCode, checkEmailLink, checkGuestSecret, checkPassword, issueEmailCode, proveEmailToAdd, refreshRoleHint } from "./sign-in";
import crypto from "crypto";

const NOW = new Date("2026-12-23T18:00:00Z");

function addUser(email: string, more: Partial<Row> = {}) {
  const user: Row = {
    id: `user-${db.users.length + 1}`,
    email,
    displayName: email.split("@")[0],
    role: "user",
    emailVerifiedAt: new Date("2026-01-01"),
    passwordHash: bcrypt.hashSync("correct horse", 4),
    guestSince: null,
    deviceSecretHash: null,
    retiredAt: null,
    ...more,
  };
  db.users.push(user);
  return user;
}

beforeEach(() => {
  db.users = [];
  db.codes = [];
  db.clubRoles = [];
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

  it("signs in an Account that has a password, which still works too (#97)", async () => {
    const casey = addUser("casey@example.com", { passwordHash: bcrypt.hashSync("correct horse", 4) });
    const { code } = await issueEmailCode("casey@example.com", "sign_in");

    expect(await checkEmailCode("casey@example.com", code)).toMatchObject({ id: casey.id });
    expect(await checkPassword("casey@example.com", "correct horse")).toMatchObject({ id: casey.id });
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

  it("creates an Account for an email with none, and signs it in (#56)", async () => {
    addUser("jordan@another.example", { handle: "jordan" }); // already has the handle "jordan"
    const { code } = await issueEmailCode("Jordan@Example.com", "sign_in");

    const result = await checkEmailCode("jordan@example.com", code);
    expect(result).toMatchObject({ isNew: true });
    const created = db.users.find((u) => u.id === result!.id)!;
    expect(created).toMatchObject({
      email: "jordan@example.com",
      emailVerifiedAt: NOW,
      displayName: "jordan",
      handle: "jordan2",
    });
  });

  it("gives a new Account no password that can sign in, until one is set (#56)", async () => {
    const { code } = await issueEmailCode("jordan@example.com", "sign_in");
    const { id } = (await checkEmailCode("jordan@example.com", code))!;
    const hash = db.users.find((u) => u.id === id)!.passwordHash as string;

    expect(hash).toBeTruthy();
    for (const guess of ["", hash, "password", "!"]) {
      expect(await checkPassword("jordan@example.com", guess)).toBeNull();
    }

    // The existing reset flow sets a real one.
    db.users.find((u) => u.id === id)!.passwordHash = bcrypt.hashSync("a new password", 4);
    expect(await checkPassword("jordan@example.com", "a new password")).toMatchObject({ id });
  });

  it("isn't new when the Account already existed", async () => {
    addUser("riley@example.com");
    const { code } = await issueEmailCode("riley@example.com", "sign_in");
    expect(await checkEmailCode("riley@example.com", code)).toMatchObject({ isNew: false });
  });

  it("can't be used to sign in when it was sent to add an email", async () => {
    addUser("riley@example.com");
    const { code } = await issueEmailCode("riley@example.com", "add_email");
    expect(await checkEmailCode("riley@example.com", code)).toBeNull();
  });
});

describe("a code to add an email to a Guest (#63)", () => {
  it("proves the email, once, without signing anyone in", async () => {
    const { code } = await issueEmailCode("Riley@Example.com", "add_email");

    expect(await proveEmailToAdd(" riley@example.COM", code)).toBe(true);
    expect(await proveEmailToAdd("riley@example.com", code)).toBe(false);
  });

  it("can't be a code sent to sign in", async () => {
    addUser("riley@example.com");
    const { code } = await issueEmailCode("riley@example.com", "sign_in");

    expect(await proveEmailToAdd("riley@example.com", code)).toBe(false);
  });

  it("refuses a wrong code, and one for another email", async () => {
    const { code } = await issueEmailCode("riley@example.com", "add_email");
    const wrong = code === "000000" ? "111111" : "000000";

    expect(await proveEmailToAdd("riley@example.com", wrong)).toBe(false);
    expect(await proveEmailToAdd("casey@example.com", code)).toBe(false);
  });

  it("stops working after 15 minutes", async () => {
    const { code } = await issueEmailCode("riley@example.com", "add_email");

    jest.setSystemTime(new Date(NOW.getTime() + 15 * 60_000 + 1));
    expect(await proveEmailToAdd("riley@example.com", code)).toBe(false);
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

describe("the link in the email (#55)", () => {
  it("signs in the Account with that email", async () => {
    const riley = addUser("riley@example.com");
    const { token } = await issueEmailCode("riley@example.com", "sign_in");

    expect(token).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    expect(await checkEmailLink(token)).toMatchObject({ id: riley.id });
  });

  it("stores only a hash of the token", async () => {
    const { token, code } = await issueEmailCode("riley@example.com", "sign_in");
    const stored = JSON.stringify(db.codes);
    expect(stored).not.toContain(token);
    expect(stored).not.toContain(code);
  });

  it("works only once, and then the code doesn't work either", async () => {
    addUser("riley@example.com");
    const { token, code } = await issueEmailCode("riley@example.com", "sign_in");

    expect(await checkEmailLink(token)).not.toBeNull();
    expect(await checkEmailLink(token)).toBeNull();
    expect(await checkEmailCode("riley@example.com", code)).toBeNull();
  });

  it("stops working once the code has been used", async () => {
    addUser("riley@example.com");
    const { token, code } = await issueEmailCode("riley@example.com", "sign_in");

    expect(await checkEmailCode("riley@example.com", code)).not.toBeNull();
    expect(await checkEmailLink(token)).toBeNull();
  });

  it("stops working after 15 minutes", async () => {
    addUser("riley@example.com");
    const { token } = await issueEmailCode("riley@example.com", "sign_in");

    jest.setSystemTime(new Date(NOW.getTime() + 15 * 60_000 + 1));
    expect(await checkEmailLink(token)).toBeNull();
  });

  it("stops working after five wrong codes", async () => {
    addUser("riley@example.com");
    const { token, code } = await issueEmailCode("riley@example.com", "sign_in");
    const wrong = code === "000000" ? "111111" : "000000";

    for (let i = 0; i < 5; i++) await checkEmailCode("riley@example.com", wrong);
    expect(await checkEmailLink(token)).toBeNull();
  });

  it("refuses a made-up token, and one sent to add an email", async () => {
    addUser("riley@example.com");
    const { token } = await issueEmailCode("riley@example.com", "add_email");

    expect(await checkEmailLink("made-up-token-made-up-token-made-up-token-123")).toBeNull();
    expect(await checkEmailLink(token)).toBeNull();
  });

  it("creates an Account for an email with none, as the code does", async () => {
    const { token } = await issueEmailCode("jordan@example.com", "sign_in");
    expect(await checkEmailLink(token)).toMatchObject({ isNew: true });
    expect(db.users.map((u) => u.email)).toEqual(["jordan@example.com"]);
  });
});

describe("a Guest's device secret (#60)", () => {
  const secretHash = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

  it("signs the Guest in, without an email in the session", async () => {
    const guest = addUser("guest-abc@guest.invalid", {
      displayName: "Sam",
      guestSince: new Date("2026-12-20"),
      deviceSecretHash: secretHash("the-device-secret"),
    });

    expect(await checkGuestSecret("the-device-secret")).toEqual({
      id: guest.id,
      email: null,
      name: "Sam",
      role: "user",
      guest: true,
      isNew: false,
    });
  });

  it("refuses a wrong secret", async () => {
    addUser("guest-abc@guest.invalid", { guestSince: new Date("2026-12-20"), deviceSecretHash: secretHash("right") });
    expect(await checkGuestSecret("wrong")).toBeNull();
    expect(await checkGuestSecret("")).toBeNull();
  });

  it("refuses the secret of a retired Guest", async () => {
    addUser("guest-abc@guest.invalid", {
      guestSince: new Date("2026-12-20"),
      deviceSecretHash: secretHash("the-device-secret"),
      retiredAt: new Date("2026-12-22"),
    });
    expect(await checkGuestSecret("the-device-secret")).toBeNull();
  });

  it("refuses it once the Guest has become an ordinary Account", async () => {
    addUser("sam@example.com", { guestSince: null, deviceSecretHash: secretHash("the-device-secret") });
    expect(await checkGuestSecret("the-device-secret")).toBeNull();
  });

  it("can't be signed in to by password or by its placeholder email", async () => {
    addUser("guest-abc@guest.invalid", { guestSince: new Date("2026-12-20"), passwordHash: "!unusable" });
    expect(await checkPassword("guest-abc@guest.invalid", "!unusable")).toBeNull();
    const { code } = await issueEmailCode("guest-abc@guest.invalid", "sign_in");
    expect(await checkEmailCode("guest-abc@guest.invalid", code)).toBeNull();
  });
});

describe("a retired Account", () => {
  it("can't sign in by code or password", async () => {
    addUser("riley@example.com", { retiredAt: new Date("2026-12-22") });
    const { code } = await issueEmailCode("riley@example.com", "sign_in");
    expect(await checkEmailCode("riley@example.com", code)).toBeNull();
    expect(await checkPassword("riley@example.com", "correct horse")).toBeNull();
  });
});

describe("the Admin hint in the session (#77)", () => {
  it("comes from the Account's Admin role in the Founders Club", async () => {
    const user = addUser("alex@example.com");
    db.clubRoles.push({ id: "r1", clubId: "founders-club", userId: user.id, role: "admin" });

    expect((await checkPassword("alex@example.com", "correct horse"))?.role).toBe("admin");
  });

  it("ignores the account-wide column, and roles in other Clubs than the open one", async () => {
    const user = addUser("reese@example.com", { role: "admin" });
    db.clubRoles.push({ id: "r1", clubId: "club-riverside", userId: user.id, role: "admin" });
    // A Scorekeeper in the Founders Club, which is the Club open.
    db.clubRoles.push({ id: "r2", clubId: "founders-club", userId: user.id, role: "scorekeeper" });

    expect((await checkPassword("reese@example.com", "correct horse"))?.role).toBe("user");
  });
});

describe("refreshing the Admin hint in a signed-in session (#77)", () => {
  const FIVE_MINUTES = 5 * 60_000;

  it("keeps it for 5 minutes, then reads the Club's roles again", async () => {
    const user = addUser("drew@example.com");
    const token = { id: user.id, role: "user", roleCheckedAt: NOW.getTime() };
    db.clubRoles.push({ id: "r1", clubId: "founders-club", userId: user.id, role: "admin" });

    expect(await refreshRoleHint(token, new Date(NOW.getTime() + FIVE_MINUTES - 1))).toEqual(token);
    expect(await refreshRoleHint(token, new Date(NOW.getTime() + FIVE_MINUTES))).toEqual({
      ...token,
      role: "admin",
      roleCheckedAt: NOW.getTime() + FIVE_MINUTES,
    });
  });

  it("reads it at once after the Account switches Clubs (#78)", async () => {
    const user = addUser("drew@example.com");
    const token = { id: user.id, role: "user", roleCheckedAt: NOW.getTime() };
    db.clubRoles.push({ id: "r1", clubId: "founders-club", userId: user.id, role: "admin" });

    expect(await refreshRoleHint(token, new Date(NOW.getTime() + 1000), { force: true })).toEqual({
      ...token,
      role: "admin",
      roleCheckedAt: NOW.getTime() + 1000,
    });
  });

  it("reads it at once for a session from before, with no time on it", async () => {
    const user = addUser("drew@example.com");

    expect(await refreshRoleHint({ id: user.id, role: "admin" }, NOW)).toEqual({
      id: user.id,
      role: "user",
      roleCheckedAt: NOW.getTime(),
    });
  });
});
