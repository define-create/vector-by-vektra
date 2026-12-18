/**
 * Checks a model's reply before anything in it reaches the review. Only people
 * who were sent can be named, a name that fits two of them is never taken as
 * sure, and whatever is malformed becomes a blank field on its card. Anything
 * else in the reply, such as an Event or a date, is ignored.
 */

import type { DraftPlayer } from "@/lib/enter/draft";
import type { ReadMatch, ReadName } from "@/lib/enter/review";
import { nameKey, normaliseName } from "@/lib/name-key";

/** Someone the text may name, under the key the model sees. */
export interface Person {
  key: string;
  player: DraftPlayer;
}

export const MAX_GUESSES = 3;
const MAX_SCORE = 99;

type Fields = Record<string, unknown>;
const fields = (v: unknown): Fields => (typeof v === "object" && v !== null ? (v as Fields) : {});

const firstName = (name: string) => nameKey(name).split(" ")[0];

/** Who else the written name fits as well: someone with exactly that name, or with the same first name. */
function rivals(written: string, chosen: Person, people: Person[]): Person[] {
  const key = nameKey(written);
  const others = people.filter((p) => p !== chosen);
  const exact = others.filter((p) => nameKey(p.player.name) === key);
  if (exact.length > 0 || nameKey(chosen.player.name) === key) return exact;
  return firstName(chosen.player.name) === key ? others.filter((p) => firstName(p.player.name) === key) : [];
}

function checkName(raw: unknown, byKey: Map<string, Person>, people: Person[]): ReadName {
  const { written: rawWritten, id, sure, guesses: rawGuesses } = fields(raw);
  const written = typeof rawWritten === "string" ? normaliseName(rawWritten) : "";
  const known = (v: unknown) => (typeof v === "string" ? byKey.get(v) : undefined);

  // Nobody is put in a Match without being named in the text.
  if (!written) return { written: "", player: null, unsure: false, guesses: [] };

  const chosen = known(id);
  const others = chosen ? rivals(written, chosen, people) : [];
  if (chosen && sure === true && others.length === 0) {
    return { written, player: chosen.player, unsure: false, guesses: [] };
  }
  const guessed = (Array.isArray(rawGuesses) ? rawGuesses : []).flatMap((g) => known(g) ?? []);
  const guesses = [...new Set([...(chosen ? [chosen] : []), ...others, ...guessed])].slice(0, MAX_GUESSES);
  return { written, player: null, unsure: chosen !== undefined, guesses: guesses.map((p) => p.player) };
}

const checkScore = (v: unknown) =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= MAX_SCORE ? v : null;

/** The Matches in the reply, or null when it isn't a list of Matches at all. */
export function checkReply(reply: unknown, people: Person[]): ReadMatch[] | null {
  const { matches } = fields(reply);
  if (!Array.isArray(matches)) return null;
  const byKey = new Map(people.map((p) => [p.key, p]));
  return matches.map((raw) => {
    const team1 = fields(fields(raw).team1);
    const team2 = fields(fields(raw).team2);
    const name = (v: unknown) => checkName(v, byKey, people);
    return {
      names: [name(team1.player1), name(team1.player2), name(team2.player1), name(team2.player2)],
      scores: [checkScore(team1.score), checkScore(team2.score)],
    };
  });
}
