/**
 * An in-memory "Event" table for route tests: the Prisma calls that
 * lib/services/event-record.ts makes, with the unique name key. An Event
 * without a Club is the Founders Club's (#81). Test use only.
 */

export interface FakeEvent {
  id: string;
  name: string;
  nameKey: string;
  createdByUserId: string;
  createdAt?: Date;
  clubId?: string;
}

const withClub = (r: FakeEvent) => ({ clubId: "founders-club", ...r });

type NewEvent = Omit<FakeEvent, "id">;

export function fakeEvents(rows: FakeEvent[] = []) {
  let nextId = 0;
  const add = (data: NewEvent) => {
    const row = { id: `event-${nextId++}`, ...data };
    rows.push(row);
    return row;
  };
  const table = {
    findUnique: jest.fn(async ({ where }: { where: { nameKey: string } }) => {
      const row = rows.find((r) => r.nameKey === where.nameKey);
      return row ? withClub(row) : null;
    }),
    createMany: jest.fn(async ({ data }: { data: NewEvent[] }) => {
      const fresh = data.filter((d) => !rows.some((r) => r.nameKey === d.nameKey));
      fresh.forEach(add);
      return { count: fresh.length };
    }),
    create: jest.fn(async ({ data }: { data: NewEvent }) => add(data)),
    update: jest.fn(async ({ where, data }: { where: { id: string }; data: Partial<FakeEvent> }) =>
      Object.assign(rows.find((r) => r.id === where.id)!, data)),
    delete: jest.fn(async ({ where }: { where: { id: string } }) =>
      rows.splice(rows.findIndex((r) => r.id === where.id), 1)[0]),
  };
  return { rows, table };
}
