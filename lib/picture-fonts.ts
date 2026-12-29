import { WORDMARK_FONT } from "@/components/Wordmark";

/**
 * The fonts the share pictures draw with: Geist for their words, and Geist Bold under a name
 * of its own for the wordmark alone, so no other word in a picture changes weight.
 * TTF files, as the image generator can't read woff2. A warm instance keeps them between requests.
 */

type PictureFont = { name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" };

let fonts: PictureFont[] | null = null;

async function fontFile(origin: string, file: string): Promise<ArrayBuffer> {
  const res = await fetch(`${origin}/fonts/${file}`);
  if (!res.ok) throw new Error(`Font fetch failed: ${file} ${res.status}`);
  return res.arrayBuffer();
}

export async function pictureFonts(reqUrl: string): Promise<PictureFont[]> {
  if (fonts) return fonts;
  const origin = new URL(reqUrl).origin;
  const [regular, bold] = await Promise.all([fontFile(origin, "geist-400.ttf"), fontFile(origin, "geist-700.ttf")]);
  fonts = [
    { name: "Geist", data: regular, weight: 400, style: "normal" },
    { name: WORDMARK_FONT, data: bold, weight: 700, style: "normal" },
  ];
  return fonts;
}
