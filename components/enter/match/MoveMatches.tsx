"use client";

import { useState } from "react";
import Sheet from "./Sheet";
import { errorBox, ghostButton, primaryButton } from "./ui";

/** "Move today's 2 Matches too?", offered after switching Events (#39). */
export default function MoveMatches({
  from,
  to,
  count,
  onMoved,
  onDone,
  onClose,
}: {
  /** Null for No Event, here and in `to`. */
  from: string | null;
  to: string | null;
  count: number;
  /** Given the Event's name as the server has it. */
  onMoved: (event: string | null) => void;
  /** Moved, or left where they are. */
  onDone: () => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const one = count === 1;
  const them = one ? "it" : "them";

  async function move() {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/events/move", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from, to }),
      });
      const data = (await res.json()) as { event?: string | null };
      if (!res.ok || data.event === undefined) throw new Error("not moved");
      onMoved(data.event);
      onDone();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <Sheet
      title={one ? "Move today’s Match too?" : `Move today’s ${count} Matches too?`}
      closeLabel={null}
      onClose={onClose}
    >
      <p className="text-[15px] break-words">
        {from === null ? `You recorded ${them} with No Event. ` : `You recorded ${them} under “${from}”. `}
        {to === null
          ? `Moving leaves ${them} with No Event.`
          : `Moving puts ${them} under “${to}”, and the Players join its Roster.`}
        {" Scores stay the same."}
      </p>
      {failed && (
        <p role="alert" className={errorBox}>
          {one ? "The Match wasn’t moved." : "The Matches weren’t moved."} Please try again.
        </p>
      )}
      <button type="button" className={primaryButton} disabled={busy} onClick={move}>
        {busy ? "Moving…" : one ? "Move it" : `Move ${count} Matches`}
      </button>
      <button type="button" className={ghostButton} disabled={busy} onClick={onDone}>
        {`Leave ${them} there`}
      </button>
    </Sheet>
  );
}
