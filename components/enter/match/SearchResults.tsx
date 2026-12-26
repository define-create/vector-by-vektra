"use client";

import { PlayerHint } from "./LookAlikeWarning";
import { addRow, sheetRow } from "./ui";
import type { FoundPlayer } from "./usePlayerSearch";

/** The one button, everywhere, that adds a typed name as a new Player (#99). */
export function AddNewPlayerButton({ name, onAdd }: { name: string; onAdd: (name: string) => void }) {
  return (
    <button type="button" className={addRow} onClick={() => onAdd(name)}>
      Add &ldquo;{name}&rdquo; as a new Player
    </button>
  );
}

/** The Players found in the Club, then "Add '…' as a new Player" when nobody has that name. */
export default function SearchResults({
  shown,
  newName,
  onPick,
  onNew,
}: {
  shown: FoundPlayer[];
  /** The name offered as a new Player, or null. */
  newName: string | null;
  onPick: (player: FoundPlayer) => void;
  onNew: (name: string) => void;
}) {
  return (
    <div className="grid gap-2">
      {shown.map((p) =>
        p.optOutPredictions ? (
          <div key={p.id} className={`${sheetRow} cursor-not-allowed opacity-60`} aria-disabled="true">
            <span className="truncate">{p.displayName}</span>
            <small className="text-sm font-medium text-(--em-sub)">Opted out of projections</small>
          </div>
        ) : (
          <button key={p.id} type="button" className={sheetRow} onClick={() => onPick(p)}>
            <span className="truncate">{p.displayName}</span>
            <PlayerHint player={p} among={shown} />
          </button>
        ),
      )}
      {newName && <AddNewPlayerButton name={newName} onAdd={onNew} />}
    </div>
  );
}
