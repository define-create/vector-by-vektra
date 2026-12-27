// For tests only: a small in-memory stand-in for the Prisma client, for route
// tests that run real services (the Merge service, the sign-in service) over
// several tables. It understands the `where` conditions those services use;
// anything else fails the match, so a test notices.
//
//   jest.mock("@/lib/db", () => ({ prisma: {} }));
//   const fake = fakePrisma();
//   beforeEach(() => Object.assign(prisma, fake.reset()));

export type Row = Record<string, unknown> & { id: string };

const TABLES = [
  "user", "player", "match", "matchParticipant", "inviteToken", "mergeRequest", "auditEvent",
  "emailCode", "club", "clubMember", "clubRole", "rosterEntry", "ratingSnapshot", "disputePlayer", "dispute",
  "event", "game", "clubMergeRequest", "clubMergeNotice", "recordedTwice", "badge", "givenBadge",
] as const;
export type Table = (typeof TABLES)[number];

/** What a new row gets when the code doesn't set it, as the schema's defaults. */
const DEFAULTS: Partial<Record<Table, Record<string, unknown>>> = {
  emailCode: { wrongTries: 0, usedAt: null },
  mergeRequest: { decidedAt: null },
  clubMergeRequest: { decidedAt: null, decidedByUserId: null, outcome: null },
  clubMergeNotice: { seenAt: null },
  recordedTwice: { keptAt: null, keptByUserId: null },
  badge: { description: null, position: 0, oneHolder: false, adminsCanGive: false },
  givenBadge: { clubId: null, givenByUserId: null, takenBackAt: null, takenBackByUserId: null, note: null, chosenAt: null },
  inviteToken: { claimedAt: null, claimedByUserId: null },
  clubMember: { leftAt: null },
  clubRole: { grantedByUserId: null },
  user: { role: "user", scorekeeperSince: null, guestSince: null, retiredAt: null },
};

export function fakePrisma() {
  const db = Object.fromEntries(TABLES.map((t) => [t, [] as Row[]])) as Record<Table, Row[]>;

  /** Whether a row meets a Prisma `where`. */
  function fits(row: Row, where: Record<string, unknown> = {}): boolean {
    return Object.entries(where).every(([k, v]) => {
      // A compound unique key, such as clubId_playerId: { clubId, playerId }.
      if (k.includes("_") && v && typeof v === "object" && Object.keys(v).every((f) => k.split("_").includes(f))) {
        return fits(row, v as Record<string, unknown>);
      }
      if (k === "OR" && Array.isArray(v)) return v.some((alt) => fits(row, alt as Record<string, unknown>));
      if (k === "participants" && v && typeof v === "object") {
        // A Match with "some participant is this Player".
        const some = (v as { some?: Record<string, unknown> }).some;
        return Boolean(some) && db.matchParticipant.some((p) => p.matchId === row.id && fits(p, some));
      }
      if (k === "match" && v && typeof v === "object") {
        // A participant's Match: "some participant is this Player", or the Match's own fields.
        const some = (v as { participants?: { some?: Record<string, unknown> } }).participants?.some;
        if (some) return db.matchParticipant.some((p) => p.matchId === row.matchId && fits(p, some));
        const match = db.match.find((m) => m.id === row.matchId);
        return Boolean(match && fits(match, v as Record<string, unknown>));
      }
      if (v === null) return row[k] === null || row[k] === undefined;
      if (typeof v !== "object" || v instanceof Date) return row[k] === v;
      // A related row's own fields, such as a Player's "deletedAt: null" (#90).
      const rel = RELATIONS[k];
      if (rel) {
        const related = db[rel.table].find((r) => r.id === row[rel.field]);
        return Boolean(related && fits(related, v as Record<string, unknown>));
      }
      const c = v as Record<string, unknown>;
      if ("equals" in c) return String(row[k]).toLowerCase() === String(c.equals).toLowerCase();
      if ("not" in c) return c.not === null ? row[k] != null : row[k] !== c.not;
      if ("in" in c) return (c.in as unknown[]).includes(row[k]);
      if ("notIn" in c) return !(c.notIn as unknown[]).includes(row[k]);
      if ("gt" in c) return (row[k] as number) > (c.gt as number);
      if ("lt" in c) return (row[k] as number) < (c.lt as number);
      if ("gte" in c) return (row[k] as number) >= (c.gte as number);
      return false;
    });
  }

  /** The tables behind the relations the code includes, and the field that points at each. */
  const RELATIONS: Record<string, { table: Table; field: string }> = {
    player: { table: "player", field: "playerId" },
    invitedBy: { table: "user", field: "invitedByUserId" },
    user: { table: "user", field: "userId" },
    grantedBy: { table: "user", field: "grantedByUserId" },
    badge: { table: "badge", field: "badgeId" },
    club: { table: "club", field: "clubId" },
  };

  /** A row with the relations an `include` asks for. */
  function withIncludes(name: Table, row: Row | undefined, include?: Record<string, unknown>): Row | null {
    if (!row) return null;
    if (!include) return row;
    const out = { ...row };
    for (const key of Object.keys(include)) {
      const back = BACK_RELATIONS[`${name}.${key}`];
      if (back?.one) {
        out[key] = rowsPointingAt(back, row)[0] ?? null;
        continue;
      }
      const rel = RELATIONS[key];
      if (!rel) throw new Error(`fakePrisma doesn't know the relation ${key}`);
      out[key] = db[rel.table].find((r) => r.id === row[rel.field]) ?? null;
    }
    return out;
  }

  /**
   * The relations a `select` can follow back to rows that point at this one:
   * an Account's Player and roles, and a Player's memberships, which the open
   * Club reads (#83). Other selected fields come back with the whole row.
   */
  const BACK_RELATIONS: Record<string, { table: Table; field: string; one?: boolean }> = {
    "user.player": { table: "player", field: "userId", one: true },
    "user.clubRoles": { table: "clubRole", field: "userId" },
    "player.clubMemberships": { table: "clubMember", field: "playerId" },
  };

  /** The rows of a back-relation that point at this row, and fit `where`. */
  function rowsPointingAt(back: { table: Table; field: string }, row: Row, where?: Record<string, unknown>): Row[] {
    return db[back.table].filter((r) => r[back.field] === row.id && fits(r, where));
  }

  /** A row with the back-relations a `select` asks for. */
  function withSelect(name: Table, row: Row | null, select?: Record<string, unknown>): Row | null {
    if (!row || !select) return row;
    const out: Row = { ...row };
    for (const [key, spec] of Object.entries(select)) {
      const back = BACK_RELATIONS[`${name}.${key}`];
      if (!back) continue;
      const nested = (typeof spec === "object" ? spec : {}) as { where?: Record<string, unknown>; select?: Record<string, unknown> };
      const found = rowsPointingAt(back, row, nested.where).map((r) => withSelect(back.table, r, nested.select));
      out[key] = back.one ? (found[0] ?? null) : found;
    }
    return out;
  }

  function apply(row: Row, data: Record<string, unknown>) {
    for (const [k, v] of Object.entries(data)) {
      row[k] = v && typeof v === "object" && "increment" in v ? (row[k] as number) + (v as { increment: number }).increment : v;
    }
  }

  function table(name: Table) {
    const rows = () => db[name];
    const uniqueEmailClash = (data: Record<string, unknown>, except: Row[] = []) =>
      name === "user" && typeof data.email === "string" && rows().some((u) => u.email === data.email && !except.includes(u));
    const clash = () => Object.assign(new Error("Unique constraint failed on email"), { code: "P2002" });
    return {
      findUnique: jest.fn(async ({ where, include, select }) =>
        withSelect(name, withIncludes(name, rows().find((r) => fits(r, where)), include), select)),
      findFirst: jest.fn(async ({ where, orderBy, include, select } = {}) => {
        const found = rows().filter((r) => fits(r, where));
        return withSelect(name, withIncludes(name, orderBy?.createdAt === "desc" ? found[found.length - 1] : found[0], include), select);
      }),
      findMany: jest.fn(async ({ where, include, select } = {}) =>
        rows().filter((r) => fits(r, where)).map((r) => withSelect(name, withIncludes(name, r, include), select)),
      ),
      count: jest.fn(async ({ where } = {}) => rows().filter((r) => fits(r, where)).length),
      // One field in `by`, counted with `_count: { id: true }`: all the app uses.
      groupBy: jest.fn(async ({ by: [field], where }: { by: string[]; where?: Record<string, unknown> }) => {
        const counts = new Map<unknown, number>();
        for (const r of rows().filter((r) => fits(r, where))) counts.set(r[field], (counts.get(r[field]) ?? 0) + 1);
        return [...counts].map(([value, n]) => ({ [field]: value, _count: { id: n } }));
      }),
      create: jest.fn(async ({ data }) => {
        if (uniqueEmailClash(data)) throw clash();
        const row = { id: `${name}-${rows().length + 1}`, createdAt: new Date(), ...DEFAULTS[name], ...data } as Row;
        rows().push(row);
        return row;
      }),
      update: jest.fn(async ({ where, data }) => {
        const row = rows().find((r) => fits(r, where));
        if (!row) throw new Error(`No ${name} to update`);
        apply(row, data);
        return row;
      }),
      upsert: jest.fn(async ({ where, create, update }) => {
        const row = rows().find((r) => fits(r, where));
        if (row) {
          apply(row, update);
          return row;
        }
        const made = { id: `${name}-${rows().length + 1}`, createdAt: new Date(), ...DEFAULTS[name], ...create } as Row;
        rows().push(made);
        return made;
      }),
      delete: jest.fn(async ({ where }) => {
        const row = rows().find((r) => fits(r, where));
        if (!row) throw new Error(`No ${name} to delete`);
        db[name] = rows().filter((r) => r !== row);
        return row;
      }),
      deleteMany: jest.fn(async ({ where } = {}) => {
        const before = rows().length;
        db[name] = rows().filter((r) => !fits(r, where));
        return { count: before - rows().length };
      }),
      updateMany: jest.fn(async ({ where, data }) => {
        const found = rows().filter((r) => fits(r, where));
        if (uniqueEmailClash(data, found)) throw clash();
        found.forEach((r) => apply(r, data));
        return { count: found.length };
      }),
    };
  }

  /** Empties every table, and returns a fresh client to put on the mocked prisma. */
  function reset() {
    for (const t of TABLES) db[t] = [];
    const client: Record<string, unknown> = Object.fromEntries(TABLES.map((t) => [t, table(t)]));
    // Row locks (SELECT … FOR UPDATE) have nothing to do in memory.
    client.$queryRaw = jest.fn(async () => []);
    client.$transaction = jest.fn(async (arg: unknown) =>
      Array.isArray(arg) ? Promise.all(arg) : (arg as (tx: unknown) => unknown)(client),
    );
    return client;
  }

  return { db, reset };
}
