import { findCollisions, formatReport, readLiveTags, summarise, type Db } from "./report";

const tags = [
  { tag: "Friday Ladder", matches: 4 },
  { tag: "sat social", matches: 1 },
  { tag: "Sat Social", matches: 7 },
  { tag: "Sat  Social ", matches: 2 },
];

function fakeDb(canWrite: boolean) {
  const sent: string[] = [];
  const db: Db = {
    query: async (sql) => {
      sent.push(sql);
      if (sql.includes("canWrite")) return { rows: [{ canWrite }] };
      if (sql.includes('FROM "Match"')) return { rows: tags.map((row) => ({ ...row })) };
      return { rows: [] };
    },
  };
  return { db, sent };
}

describe("readLiveTags", () => {
  it("reads the Tags inside a read-only transaction", async () => {
    const { db, sent } = fakeDb(false);
    await expect(readLiveTags(db)).resolves.toEqual(tags);
    expect(sent[0]).toBe("BEGIN READ ONLY");
    expect(sent.at(-1)).toBe("ROLLBACK");
  });

  it("fails before reading any Tag if the login can write", async () => {
    const { db, sent } = fakeDb(true);
    await expect(readLiveTags(db)).rejects.toThrow("can write");
    expect(sent.some((sql) => sql.includes('FROM "Match"'))).toBe(false);
    expect(sent.at(-1)).toBe("ROLLBACK");
  });
});

describe("findCollisions", () => {
  it("groups Tags that differ only by case or spacing, most used first", () => {
    expect(findCollisions(tags).map((group) => group.map((t) => t.tag))).toEqual([
      ["Sat Social", "Sat  Social ", "sat social"],
    ]);
  });

  it("finds none when every Tag is a different name", () => {
    expect(findCollisions([tags[0], tags[2]])).toEqual([]);
  });
});

it("reports Match counts and points out extra spaces", () => {
  expect(formatReport(findCollisions(tags))).toBe(
    ['Group 1', '  "Sat Social"  7 Matches', '  "Sat  Social "  2 Matches  (extra spaces)', '  "sat social"  1 Match'].join("\n"),
  );
});

it("keeps Tags out of the counts that go on GitHub", () => {
  const summary = summarise(tags, findCollisions(tags));
  expect(summary).toBe("Tags in use: 4. Groups that differ only by case or spacing: 1 (Tags in them: 3).");
  expect(summary).not.toMatch(/social/i);
});
