/**
 * Tags that differ only by case or spacing (#35). Event names are unique
 * ignoring both, so each group here would become one Event while its Matches
 * still carry different Tags.
 */

import { nameKey, normaliseName } from "@/lib/name-key";

/** The part of a pg Client these functions use. */
export interface Db {
  query(sql: string): Promise<{ rows: Record<string, unknown>[] }>;
}

export interface TagCount {
  tag: string;
  matches: number;
}

// A role counts as able to write if it, or any role it can switch to, has a
// write privilege on any table in public, even on a single column.
const CAN_WRITE = `
  SELECT EXISTS (
    SELECT 1
    FROM pg_roles r
    CROSS JOIN pg_class c
    WHERE pg_has_role(current_user, r.oid, 'MEMBER')
      AND c.relnamespace = 'public'::regnamespace
      AND c.relkind IN ('r', 'p', 'v')
      AND (has_any_column_privilege(r.oid, c.oid, 'INSERT, UPDATE')
        OR has_table_privilege(r.oid, c.oid, 'DELETE, TRUNCATE'))
  ) AS "canWrite"`;

// Void Matches are left out: the Event migration makes no Event from them.
const LIVE_TAGS = `
  SELECT "tag", count(*)::int AS matches
  FROM "Match"
  WHERE "tag" IS NOT NULL AND "voidedAt" IS NULL
  GROUP BY "tag"`;

/** Reads the live Tags in a read-only transaction. Throws if the login can write. */
export async function readLiveTags(db: Db): Promise<TagCount[]> {
  await db.query("BEGIN READ ONLY");
  try {
    const { rows } = await db.query(CAN_WRITE);
    if (rows[0]?.canWrite !== false) {
      throw new Error("this login can write. Use the read-only login (vector_readonly).");
    }
    return (await db.query(LIVE_TAGS)).rows as unknown as TagCount[];
  } finally {
    await db.query("ROLLBACK");
  }
}

/** Groups of two or more Tags with the same name key, each with its most used spelling first. */
export function findCollisions(tags: TagCount[]): TagCount[][] {
  const groups = new Map<string, TagCount[]>();
  for (const row of tags) {
    const key = nameKey(row.tag);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.entries()]
    .filter(([, group]) => group.length > 1)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, group]) => group.sort((a, b) => b.matches - a.matches || a.tag.localeCompare(b.tag)));
}

/** Counts only: safe to post on GitHub. */
export function summarise(tags: TagCount[], groups: TagCount[][]): string {
  return `Tags in use: ${tags.length}. Groups that differ only by case or spacing: ${groups.length} (Tags in them: ${groups.flat().length}).`;
}

/** The full report. It holds Tags, which can contain people's names: never post it. */
export function formatReport(groups: TagCount[][]): string {
  return groups
    .map((group, i) =>
      [
        `Group ${i + 1}`,
        ...group.map(({ tag, matches }) => {
          // Extra spaces don't show on the Admin Tags page.
          const spaces = tag === normaliseName(tag) ? "" : "  (extra spaces)";
          return `  ${JSON.stringify(tag)}  ${matches} ${matches === 1 ? "Match" : "Matches"}${spaces}`;
        }),
      ].join("\n"),
    )
    .join("\n\n");
}
