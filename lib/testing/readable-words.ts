// For tests only: the readable-words rule (docs/design.md), as a check on one file. Words are
// never smaller than 13px, and 12px is for section labels, written text-label. Words are zinc-400
// or brighter, placeholders too; zinc-600 stays only on a disabled control.

import { classesWritten, sizesWritten } from "@/lib/testing/screen-files";

/** A place that breaks the rule: its "file:line", and what it writes there. */
export type Unreadable = { where: string; written: string };

/** text-xs, or a 9 to 12px size written as a class. */
const tooSmall = (cls: string) => cls === "text-xs" || /^text-\[(9|10|11|12)px\]$/.test(cls);

/** zinc-500 or zinc-600 words or placeholders, at any opacity, except zinc-600 on a disabled control. */
const tooFaint = (cls: string, written: string) =>
  /^(text|placeholder)-zinc-(500|600)(\/\d+)?$/.test(cls) && !(/^text-zinc-600/.test(cls) && written.startsWith("disabled:"));

/** Each place in a file that breaks the rule, in the order written: classes, then sizes written as numbers (an inline fontSize, the Wordmark's size) under 13px. */
export function unreadableIn(file: string): Unreadable[] {
  const classes = classesWritten(file).filter(({ cls, written }) => tooSmall(cls) || tooFaint(cls, written));
  const sizes = sizesWritten(file).filter(({ px }) => px < 13);
  return [...classes, ...sizes].map(({ where, written }) => ({ where, written }));
}
