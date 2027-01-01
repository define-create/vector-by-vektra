"use client";

import { useState } from "react";

/**
 * Undo from a button (#149, #150): a saved Match, or a whole Round (#154). While it's on its way the
 * button is off, and if it couldn't be undone, why. `onUndo` answers null once it's undone, or why
 * it couldn't be.
 */
export function useUndo<T>(onUndo: (what: T) => Promise<string | null>) {
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);

  async function undo(what: T) {
    setUndoing(true);
    setUndoError(null);
    const error = await onUndo(what);
    setUndoing(false);
    setUndoError(error);
  }

  return { undoing, undoError, undo };
}
