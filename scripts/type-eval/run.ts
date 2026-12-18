// Measures how accurately Type reads results (#43), against the real model.
//
//   npm run eval:type                         all 100 entries
//   npm run eval:type -- --only 12,40         some entries, while changing the prompt
//   npm run eval:type -- --model <model id>   another model
//
// Run by hand, never in CI: every run costs money (the report says how many
// tokens). It uses the same prompt, model and reply checks as POST
// /api/matches/read, and needs ANTHROPIC_API_KEY in .env.local, or a sign-in
// with `ant auth login`. It touches no database. The report has made-up names
// only, so it can be posted on GitHub.
//
// Ends with 0 when the bar is met, 1 when it isn't, 2 when the run is no
// answer: an entry failed to run, or only some were run.
import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import dotenv from "dotenv";
import { READING_MODEL, readText as readWithModel } from "@/lib/reading/read-text";
import { CLUB, ENTRIES, type Entry } from "./entries";
import {
  MAX_WRONG_NAMES,
  MIN_UNCHANGED,
  clubPeople,
  parseExpected,
  readText,
  scoreEntry,
  summarise,
  type ScoredMatch,
} from "./score";

const AT_ONCE = 5;

interface Result {
  number: number;
  entry: Entry;
  matches: ScoredMatch[];
  seconds: number;
  /** Why the model's reply had no Matches, if it didn't. */
  reason: string | null;
}

const percent = (part: number, of: number) => (of === 0 ? "–" : `${((100 * part) / of).toFixed(1)}%`);

async function main() {
  const { values } = parseArgs({ options: { model: { type: "string" }, only: { type: "string" } } });
  const model = values.model ?? READING_MODEL;
  const chosen = values.only?.split(",").map(Number);
  if (chosen?.some((n) => !ENTRIES[n - 1])) throw new Error(`--only takes entry numbers from 1 to ${ENTRIES.length}.`);
  const todo = (chosen ?? ENTRIES.map((_, i) => i + 1)).map((number) => ({ number, entry: ENTRIES[number - 1]! }));

  dotenv.config({ path: ".env.local", quiet: true });
  if (!process.env.ANTHROPIC_API_KEY) delete process.env.ANTHROPIC_API_KEY; // empty: let a sign-in be found
  const client = new Anthropic({ timeout: 60_000, maxRetries: 4 });
  const used = { input: 0, output: 0 };
  // Counts the tokens of each call readWithModel makes.
  const counted = {
    messages: {
      create: async (params: Anthropic.MessageCreateParamsNonStreaming) => {
        const response = await client.messages.create(params);
        used.input += response.usage.input_tokens;
        used.output += response.usage.output_tokens;
        return response;
      },
    },
  } as unknown as Pick<Anthropic, "messages">;

  const people = clubPeople(CLUB);
  const results: Result[] = [];
  const failed: { number: number; why: string }[] = [];
  const queue = [...todo];
  const work = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const { number, entry } = next;
      const started = Date.now();
      try {
        const read = await readWithModel(counted, entry.text, people, model);
        const expected = entry.expected.map((text) => parseExpected(text, CLUB));
        results.push({
          number,
          entry,
          matches: scoreEntry(expected, read.ok ? read.matches : []),
          seconds: (Date.now() - started) / 1000,
          reason: read.ok ? null : read.reason,
        });
      } catch (err) {
        const why = err instanceof Error ? err.message : String(err);
        failed.push({ number, why });
        // Wrong key, no credit, unknown model: the rest would fail too.
        const status = err instanceof Anthropic.APIError ? err.status : undefined;
        if (!(err instanceof Anthropic.APIError) || (status && status < 429 && status !== 408)) queue.length = 0;
      }
      process.stderr.write(`\r${results.length + failed.length} of ${todo.length}`);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  process.stderr.write("\n");

  if (results.length === 0) throw new Error(`Nothing was read. ${failed[0]?.why ?? ""}`);
  results.sort((a, b) => a.number - b.number);
  const complete = failed.length === 0 && results.length === ENTRIES.length;
  const all = summarise(results.flatMap((r) => r.matches));
  console.log(report(model, results, used));
  for (const f of failed) console.log(`\nEntry ${f.number} didn't run: ${f.why}`);
  console.log(
    `\n**${!complete ? "Not a full run: no result" : all.passed ? "Passed" : "Not passed"}** (${results.length} of ${ENTRIES.length} entries)`,
  );
  process.exitCode = !complete ? 2 : all.passed ? 0 : 1;
}

function report(model: string, results: Result[], used: { input: number; output: number }): string {
  const all = summarise(results.flatMap((r) => r.matches));
  const seconds = results.map((r) => r.seconds).sort((a, b) => a - b);
  const kinds = [...new Set(results.map((r) => r.entry.kind))].map((kind) => ({
    kind,
    ...summarise(results.filter((r) => r.entry.kind === kind).flatMap((r) => r.matches)),
  }));
  const off = results.filter((r) => r.matches.some((m) => !m.unchanged));

  return [
    `Type accuracy, ${model}, ${new Date().toISOString().slice(0, 10)}`,
    "",
    "| | Result | Bar |",
    "|---|---|---|",
    `| Matches needing no change | ${percent(all.unchanged, all.matches)} (${all.unchanged} of ${all.matches}) | at least ${100 * MIN_UNCHANGED}% |`,
    `| Names wrong without a flag | ${percent(all.wrongNames, all.names)} (${all.wrongNames} of ${all.names}) | at most ${100 * MAX_WRONG_NAMES}% |`,
    "",
    `Ready to submit without a tap: ${percent(all.ready, all.matches)}. The others include names and scores the text itself leaves open, which count as read right when they're flagged.`,
    `Time per text: ${seconds[Math.floor(seconds.length / 2)]!.toFixed(1)} s in the middle, ${seconds.at(-1)!.toFixed(1)} s at most. Tokens: ${used.input} in, ${used.output} out.`,
    "",
    "| Kind | No change | Wrong names |",
    "|---|---|---|",
    ...kinds.map((k) => `| ${k.kind} | ${k.unchanged} of ${k.matches} | ${k.wrongNames} of ${k.names} |`),
    ...(off.length > 0 ? ["", "Read differently:"] : []),
    ...off.flatMap((r) => [
      "",
      `${r.number}. ${r.entry.text.replace(/\n+/g, " / ")}${r.reason ? ` (${r.reason})` : ""}`,
      ...r.matches
        .filter((m) => !m.unchanged)
        .map(
          (m) =>
            `   - expected ${m.expected ? `\`${m.expected.text}\`` : "no such Match"}, read ${m.read ? `\`${readText(m.read)}\`` : "nothing"}${m.wrongNames ? ` — ${m.wrongNames} wrong without a flag` : ""}`,
        ),
    ]),
  ].join("\n");
}

main().catch((error: Error) => {
  console.error(`The eval didn't run: ${error.message}`);
  if (/authentication/i.test(error.message)) {
    console.error("Put ANTHROPIC_API_KEY=... in .env.local (or sign in with `ant auth login`), then run it again.");
  }
  process.exitCode = 2;
});
