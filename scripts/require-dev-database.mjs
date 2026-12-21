// Runs before `npm run db:migrate` (scripts/db-migrate.mjs), which applies
// migrations to the database .env.local points at: that must only ever be dev.
//
// It reads the same files prisma.config.ts does and refuses if the target is
// the production project. Production is recognised by its Supabase project
// ref, taken from .env.prod-readonly on this machine, so no ref is in the repo.
import fs from "node:fs";
import dotenv from "dotenv";

function readEnv(path) {
  return fs.existsSync(path) ? dotenv.parse(fs.readFileSync(path)) : {};
}

// Supabase project refs are 20 lowercase letters, in the user (role.<ref>)
// or the host (db.<ref>.supabase.co).
function projectRefs(url) {
  try {
    const { username, hostname } = new URL(url);
    return new Set(`${username} ${hostname}`.match(/\b[a-z]{20}\b/g) ?? []);
  } catch {
    return new Set();
  }
}

function refuse(message) {
  console.error(`\n✋ db:migrate refused: ${message}\n`);
  process.exit(1);
}

const env = { ...process.env, ...readEnv(".env"), ...readEnv(".env.local") };
const target = env.DIRECT_URL ?? env.DATABASE_URL;
if (!target) refuse("no DIRECT_URL or DATABASE_URL is set.");

const readonlyUrl = readEnv(".env.prod-readonly").READONLY_DATABASE_URL;
if (!readonlyUrl) {
  refuse(
    ".env.prod-readonly isn't on this machine, so production can't be ruled out. " +
      "Add it, or run `npx prisma migrate dev` yourself once you're sure the target is dev.",
  );
}

const production = projectRefs(readonlyUrl);
const overlap = [...projectRefs(target)].some((ref) => production.has(ref));
if (overlap || production.size === 0) {
  refuse(
    "the local database URL points at production. " +
      "Point DIRECT_URL and DATABASE_URL in .env.local at the dev database first (#26).",
  );
}
