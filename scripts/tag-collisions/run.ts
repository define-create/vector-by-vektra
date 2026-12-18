// Lists production's Tags that differ only by case or spacing (#35).
//
//   npx tsx scripts/tag-collisions/run.ts
//
// Read-only. The list can contain people's names: keep it off GitHub, and run
// this on your machine, never in CI. Only the counts line is safe to post.
import fs from "node:fs";
import dotenv from "dotenv";
import { Client } from "pg";
import { findCollisions, formatReport, readLiveTags, summarise } from "./report";

async function main() {
  const file = ".env.prod-readonly";
  const url = fs.existsSync(file) ? dotenv.parse(fs.readFileSync(file)).READONLY_DATABASE_URL : undefined;
  if (!url) throw new Error(`${file} with READONLY_DATABASE_URL isn't on this machine.`);

  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const tags = await readLiveTags(client);
    const groups = findCollisions(tags);
    if (groups.length > 0) console.log(`PRIVATE, don't post:\n\n${formatReport(groups)}\n`);
    console.log(`Counts: ${summarise(tags, groups)}`);
  } finally {
    await client.end();
  }
}

main().catch((error: Error) => {
  console.error(`Tag report failed: ${error.message}`);
  process.exitCode = 1;
});
