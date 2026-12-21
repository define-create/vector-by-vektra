// npm run db:migrate -- --name <what_changed> [--create-only]
//
// Makes a migration from prisma/schema.prisma and applies it to dev, without
// ever resetting the database, which `prisma migrate dev` offers to do on dev.
// scripts/require-dev-database.mjs runs first and refuses production.
//
// 1. Applies the migrations already in the repo that dev doesn't have yet.
// 2. Writes the SQL that takes dev to the schema, if there's any, into
//    prisma/migrations/<UTC time>_<name>/migration.sql. It refuses what
//    ADR 0002 forbids (drops, renames, type changes, a new required column
//    without a default), enables row level security on new tables, and warns
//    about new text columns that scripts/refresh-dev/check.sql doesn't list.
// 3. Applies it, regenerates the Prisma client, and checks dev matches the
//    schema. With --create-only it stops after writing, so the SQL can be
//    read or edited first; run `npm run db:migrate` again to apply it.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const MIGRATIONS = "prisma/migrations";
const COVERAGE = "scripts/refresh-dev/check.sql";

function fail(message) {
  console.error(`\n✋ db:migrate stopped: ${message}\n`);
  process.exit(1);
}

/** Runs the Prisma CLI. Its output is shown unless it's captured. */
function prisma(args, { capture = false } = {}) {
  // On Windows npx is a .cmd file, so it needs a shell. The arguments are this
  // script's own, never typed in.
  const windows = process.platform === "win32";
  const result = spawnSync(windows ? ["npx", "prisma", ...args].join(" ") : "npx", windows ? [] : ["prisma", ...args], {
    shell: windows,
    encoding: "utf8",
    stdio: capture ? ["inherit", "pipe", "inherit"] : "inherit",
  });
  if (result.error) fail(result.error.message);
  return { status: result.status, stdout: result.stdout ?? "" };
}

function step(text) {
  console.log(`\n▸ ${text}`);
}

// --- Arguments --------------------------------------------------------------

const args = process.argv.slice(2);
const nameAt = args.indexOf("--name");
const name = nameAt >= 0 ? args[nameAt + 1] : undefined;
const createOnly = args.includes("--create-only");
const unknown = args.filter((a, i) => a !== "--create-only" && a !== "--name" && i !== nameAt + 1);
if (unknown.length > 0 || (nameAt >= 0 && !name)) {
  fail("use it as `npm run db:migrate -- --name <what_changed> [--create-only]`.");
}
if (name && !/^[a-z0-9]+(_[a-z0-9]+)*$/.test(name)) {
  fail(`"${name}" isn't a good name: use lowercase words joined by _, e.g. dispute_expiry.`);
}

// --- 1. Catch up -------------------------------------------------------------

step("Applying the migrations dev doesn't have yet");
if (prisma(["migrate", "deploy"]).status !== 0) fail("a migration in the repo didn't apply to dev.");

// --- 2. Write ----------------------------------------------------------------

step("Comparing dev with prisma/schema.prisma");
const diff = prisma(
  ["migrate", "diff", "--from-config-datasource", "--to-schema", "prisma/schema.prisma", "--script"],
  { capture: true },
);
if (diff.status !== 0) fail("Prisma couldn't compare dev with the schema.");
const sql = diff.stdout.trim();
const statements = sql
  .split("\n")
  .filter((line) => line.trim() && !line.trim().startsWith("--"))
  .join("\n");

if (statements) {
  if (!name) fail("the schema has changes to migrate. Name them: `npm run db:migrate -- --name <what_changed>`.");

  // ADR 0002: migrations only add, so the code that's live keeps working.
  const forbidden = [
    [/\bDROP\b/i, "drops something"],
    [/\bRENAME\b/i, "renames something"],
    [/ALTER COLUMN [^;]*\bTYPE\b/i, "changes a column's type"],
    [/ALTER COLUMN [^;]*SET NOT NULL/i, "makes a column required"],
    [/ADD COLUMN[^,;]*NOT NULL(?![^,;]*DEFAULT)/i, "adds a required column without a default"],
  ];
  const broken = forbidden.filter(([pattern]) => pattern.test(statements)).map(([, why]) => why);
  if (broken.length > 0) {
    console.error(`\n${sql}\n`);
    fail(
      `this SQL ${broken.join(", ")}. Migrations only add (ADR 0002). ` +
        "Change the schema so it only adds, or write this migration by hand with a reason.",
    );
  }

  // New tables get row level security, like every table in public.
  const tables = [...statements.matchAll(/CREATE TABLE "([^"]+)"/g)].map((m) => m[1]);
  const rls = tables.map((t) => `-- Row level security, like every table\nALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY;`);

  // New text columns, which Refresh dev's coverage list must name.
  const coverage = fs.readFileSync(COVERAGE, "utf8");
  const textColumns = [];
  for (const block of statements.matchAll(/CREATE TABLE "([^"]+)" \(([\s\S]*?)\n\);/g)) {
    for (const col of block[2].matchAll(/^\s*"([^"]+)" TEXT\b/gm)) textColumns.push([block[1], col[1]]);
  }
  for (const alter of statements.matchAll(/ALTER TABLE "([^"]+)"([^;]*);/g)) {
    for (const col of alter[2].matchAll(/ADD COLUMN\s+"([^"]+)" TEXT\b/g)) textColumns.push([alter[1], col[1]]);
  }
  const uncovered = textColumns.filter(([t, c]) => !coverage.includes(`('${t}', '${c}'`));

  const stamp = new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  const dir = path.join(MIGRATIONS, `${stamp}_${name}`);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "migration.sql");
  const header = `-- ${name.replace(/_/g, " ")}. Only adds (ADR 0002).\n-- Written by npm run db:migrate: read it, and say why in this line.\n\n`;
  fs.writeFileSync(file, header + [sql, ...rls].join("\n\n") + "\n");
  console.log(`  Wrote ${file.replace(/\\/g, "/")}`);
  for (const [t, c] of uncovered) {
    console.warn(`  ⚠ New text column ${t}.${c}: add it to ${COVERAGE} (and to scrub.sql if it can hold personal data), or CI fails.`);
  }

  if (createOnly) {
    console.log("\nNot applied (--create-only). Read or edit it, then run `npm run db:migrate` to apply it.\n");
    process.exit(0);
  }

  step("Applying it to dev");
  if (prisma(["migrate", "deploy"]).status !== 0) fail(`${file} didn't apply to dev. Fix it and run \`npm run db:migrate\` again.`);
} else {
  if (name) console.log("  Nothing to migrate: dev already matches the schema. No migration was written.");
  else console.log("  Dev matches the schema.");
}

// --- 3. Check ----------------------------------------------------------------

step("Regenerating the Prisma client");
if (prisma(["generate"]).status !== 0) fail("prisma generate failed.");

step("Checking dev matches the schema");
const check = prisma(
  ["migrate", "diff", "--from-config-datasource", "--to-schema", "prisma/schema.prisma", "--exit-code"],
  { capture: true },
);
if (check.status !== 0) fail("dev still differs from the schema. Compare them with `npx prisma migrate diff`.");
console.log("\n✓ Dev matches prisma/schema.prisma.\n");
