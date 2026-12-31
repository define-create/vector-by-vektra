"use client";

import { useState } from "react";

/**
 * Undo a saved Match from a button (#149, #150): while it's on its way the button is off, and if it
 * couldn't be undone, why. `onUndo` answers null once it's undone, or why it couldn't be.
 */
export function useUndo(onUndo: (matchId: string) => Promise<string | null>) {
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);

  async function undo(matchId: string) {
    setUndoing(true);
    setUndoError(null);
    const error = await onUndo(matchId);
    setUndoing(false);
    setUndoError(error);
  }

  return { undoing, undoError, undo };
}
