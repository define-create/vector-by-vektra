// For tests only: the readable-words rule (docs/design.md), as a check on one file (#125). Words
// are never smaller than 13px, and 12px is for section labels, written text-label. Words are
// zinc-400 or brighter, placeholders too. zinc-600 stays only on a disabled control.

import { classesWritten, sizesWritten } from "@/lib/testing/screen-files";

/** A place that breaks the rule: its "file:line", and what it writes there. */
export type Unreadable = { where: string; written: string };

/** A size class's px: text-xs is 12px, and text-[11px] or text-[0.7rem] say theirs. A line height after "/" doesn't count. */
function classPx(cls: string): number | undefined {
  const size = cls.split("/")[0];
  if (size === "text-xs") return 12;
  const written = /^text-\[(\d*\.?\d+)(px|rem)\]$/.exec(size);
  return written ? Number(written[1]) * (written[2] === "rem" ? 16 : 1) : undefined;
}

const tooSmall = (cls: string) => (classPx(cls) ?? 13) < 13;

/** zinc-500 and zinc-600: as a word or placeholder class at any opacity, the disabled token, or their hex in an SVG or style. */
const FAINT = /^((text|placeholder)-zinc-(500|600)(\/\d+)?|text-disabled|#(71717a|52525b))$/i;
/** A disabled control may keep zinc-600. */
const DISABLED_ALLOWED = /^text-(zinc-600|disabled)/;

const tooFaint = (cls: string, written: string) => FAINT.test(cls) && !(DISABLED_ALLOWED.test(cls) && written.startsWith("disabled:"));

/** Each place in a file that breaks the rule. Classes come first, then sizes written outside classes. */
export function unreadableIn(file: string): Unreadable[] {
  const classes = classesWritten(file).filter(({ cls, written }) => tooSmall(cls) || tooFaint(cls, written));
  const sizes = sizesWritten(file).filter(({ px }) => px < 13);
  return [...classes, ...sizes].map(({ where, written }) => ({ where, written }));
}
