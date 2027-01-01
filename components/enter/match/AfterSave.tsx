"use client";

import { teamNames, type NextPick } from "@/lib/enter/draft";
import type { NewPlayer } from "@/lib/services/match-batch";
import InviteButton from "@/components/players/InviteButton";
import { ArrowsExchangeIcon, CircleCheckIcon, RepeatIcon, UserPlusIcon, type VectorIcon } from "@/components/VectorIcons";
import { useUndo } from "./useUndo";
import { errorBox, filled, focus, textLink } from "./ui";

// After a save (#150) there's no Saved screen: the entry screen stays, with the Saved note and Next
// Match? at its top, and Other Players as its main button; after a Round (#154), the note and the
// next Round.

/** Whether the Saved note gives Invites: a line for each new Player, unless a Guest saved it. */
export const noteGivesInvites = (newPlayers: NewPlayer[], invites: boolean) => invites && newPlayers.length > 0;

/**
 * "Saved · beat Lee & Sam 11–7", or after a Round "Round 1 saved · 3 Matches" (#154), with Undo. A
 * line for each Player new to Vector offers their Invite, unless `invites` is off (a Guest can't make
 * one). Screen readers hear it from SavedStatus.
 */
export function SavedNote({
  words,
  undoName,
  newPlayers,
  invites,
  onUndo,
}: {
  /** What was saved: "Saved · " and the result from the Recorder's side (savedLine), or the Round. */
  words: string;
  /** What Undo takes back, for screen readers: "Undo beat Lee & Sam 11–7", "Undo Round 1". */
  undoName: string;
  newPlayers: NewPlayer[];
  invites: boolean;
  /** Takes back what was saved; null when the save didn't say which Matches. */
  onUndo: (() => Promise<string | null>) | null;
}) {
  const { undoing, undoError, undo } = useUndo<void>(async () => (onUndo ? onUndo() : null));
  return (
    <>
      <div data-testid="saved-note" className="flex-none rounded-2xl border-2 border-(--em-act) px-3 py-2.5">
        <div className="flex items-center gap-2.5">
          <CircleCheckIcon size={22} className="flex-none text-(--em-act-text)" />
          <span className="min-w-0 flex-1 truncate text-[16px] font-bold">{words}</span>
          {onUndo && (
            <button
              type="button"
              aria-label={`Undo ${undoName}`}
              disabled={undoing}
              onClick={() => undo()}
              className={`${textLink} -my-2 flex-none px-1 py-2 text-[16px] disabled:opacity-60`}
            >
              Undo
            </button>
          )}
        </div>
        {noteGivesInvites(newPlayers, invites) &&
          newPlayers.map((p) => (
            // One line when it fits; otherwise the Invite goes under the words.
            <div key={p.id} className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-(--em-edge) pt-2">
              <UserPlusIcon size={18} className="flex-none" />
              <span className="min-w-0 flex-[1_1_auto] truncate text-[15px]">{p.displayName} is new to Vector</span>
              {/* Handed over at the court, so the newcomer claims their Player before they leave (#69). */}
              <InviteButton
                playerId={p.id}
                playerName={p.displayName}
                playerFirstName={p.displayName.split(" ")[0]!}
                label={`Give ${p.displayName} their Invite`}
                triggerClassName={`${textLink} -my-1 ml-auto max-w-full flex-none truncate py-1 text-right text-[15px]`}
              />
            </div>
          ))}
      </div>
      {undoError !== null && (
        <p role="alert" className={errorBox}>
          {undoError}
        </p>
      )}
    </>
  );
}

/**
 * What screen readers hear as the Saved note appears: a status line that is there before the save,
 * since one added with its words already in it isn't always read out.
 */
export function SavedStatus({ words }: { words: string | null }) {
  return (
    <p role="status" className="sr-only">
      {words ?? ""}
    </p>
  );
}

const PICK_ICON: Record<NextPick["name"], VectorIcon> = { "Same four": RepeatIcon, "Swap partners": ArrowsExchangeIcon };

/** Next Match? with a row for each quick pick; one tap fills in the four. */
export function NextMatch({ picks, onPick }: { picks: NextPick[]; onPick: (pick: NextPick) => void }) {
  return (
    <>
      <h2 className="mt-1 text-[21px] leading-[1.15] font-extrabold">Next Match?</h2>
      {picks.map((pick, i) => {
        const teams = `${teamNames(pick.draft, 0)} vs ${teamNames(pick.draft, 1)}`;
        const Icon = PICK_ICON[pick.name];
        return (
          <button
            key={i}
            type="button"
            aria-label={`${pick.name}: ${teamNames(pick.draft, 0, " and ")} vs ${teamNames(pick.draft, 1, " and ")}`}
            onClick={() => onPick(pick)}
            className={`flex min-h-[58px] w-full min-w-0 flex-none items-center gap-3 rounded-[14px] border-2 ${filled} px-3.5 py-1.5 text-left active:scale-[.98] transition-transform ${focus}`}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-label text-(--em-sub)">{pick.name}</span>
              <span className="mt-0.5 block truncate text-[17px] font-bold">{teams}</span>
            </span>
            <Icon size={22} className="flex-none text-(--em-act-text)" />
          </button>
        );
      })}
    </>
  );
}
