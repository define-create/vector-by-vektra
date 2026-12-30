import type { CSSProperties } from "react";

/**
 * The Vector wordmark (docs/design.md): an emerald dot, then VECTOR in bold capitals with
 * +12% tracking. The name is written this way everywhere, so a change to it is made here.
 * The word is "Vector", shown in capitals by its style, so screen readers say it rather
 * than spell it; the dot is only decoration.
 */

/** The style at a letter size, the same on screens and in the share pictures. The dot is half the letters' height. */
function wordmarkStyle(size: number) {
  const dot: CSSProperties = { width: size / 2, height: size / 2, flexShrink: 0 };
  const word: CSSProperties = { fontSize: size, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", lineHeight: 1 };
  return { gap: Math.round(size * 0.45), dot, word };
}

export function Wordmark({ size, muted = false }: {
  size: number;
  /** zinc-300 words instead of zinc-50, as above the Club in the header. */
  muted?: boolean;
}) {
  const { gap, dot, word } = wordmarkStyle(size);
  return (
    <span className="inline-flex shrink-0 items-center" style={{ gap }}>
      <span aria-hidden="true" className="rounded-full bg-action" style={dot} />
      <span className={muted ? "text-sub" : "text-ink"} style={word}>
        Vector
      </span>
    </span>
  );
}

/** The share pictures load Geist Bold under this name (lib/picture-fonts), for the wordmark alone. */
export const WORDMARK_FONT = "Geist Wordmark";

/** emerald-500 and zinc-50: the image generator can't read the style's tokens. */
const PICTURE_DOT = "#10b981";
const PICTURE_INK = "#fafafa";

/** The wordmark in the share pictures, in plain styles: the image generator reads no classes. */
export function PictureWordmark({ size }: { size: number }) {
  const { gap, dot, word } = wordmarkStyle(size);
  return (
    <div style={{ display: "flex", alignItems: "center", gap }}>
      <div aria-hidden="true" style={{ ...dot, borderRadius: "50%", background: PICTURE_DOT }} />
      <span style={{ ...word, color: PICTURE_INK, fontFamily: WORDMARK_FONT }}>Vector</span>
    </div>
  );
}
