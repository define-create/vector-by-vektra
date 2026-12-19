import type { RecordingFor } from "@/lib/enter/draft";
import { VERB_RE } from "@/lib/import/parse-match";

const REST = ["Player3 & Player4 11-7", "Player4 11-7", ""];
const STAGES: Record<RecordingFor, string[]> = {
  me: ["me & Partner defeated Player3 & Player4 11-7", "Partner defeated Player3 & Player4 11-7", ...REST],
  others: ["Player1 & Player2 defeated Player3 & Player4 11-7", "Player2 defeated Player3 & Player4 11-7", ...REST],
};
const AND = /&|\band\b/i;

/** What's still to type on the last line of a round, shown faintly after the text. Pure. */
export function typeHint(text: string, recordingFor: RecordingFor): string {
  const line = text.slice(text.lastIndexOf("\n") + 1);
  const verb = VERB_RE.exec(line);
  const stage = /\d+-\d+/.test(line)
    ? 4
    : verb
      ? AND.test(line.slice(verb.index + verb[0].length)) ? 3 : 2
      : AND.test(line) ? 1 : 0;
  const hint = STAGES[recordingFor][stage]!;
  return line && hint ? ` ${hint}` : hint;
}
