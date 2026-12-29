/**
 * The Vector style's tokens (#112). Each class docs/design.md names gives the doc's value,
 * compiled from the global stylesheet by Tailwind itself, as the build does.
 */

import { readFileSync } from "fs";
import path from "path";
import { compile } from "@tailwindcss/node";

let build: (classes: string[]) => string;

beforeAll(async () => {
  const css = readFileSync(path.join(__dirname, "globals.css"), "utf8");
  const compiler = await compile(css, { base: __dirname, onDependency: () => {} });
  build = (classes) => compiler.build(classes);
});

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** The declarations Tailwind writes for one class, merged across its rules. */
function declarationsOf(cls: string): Record<string, string> {
  const css = build([cls]);
  const selector = "." + cls.replace(/\//g, "\\/");
  const found: Record<string, string> = {};
  for (const m of css.matchAll(new RegExp(`${escapeRegExp(selector)}\\s*\\{([^{}]*)\\}`, "g"))) {
    for (const d of m[1].split(";")) {
      const i = d.indexOf(":");
      if (i > 0) found[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
  }
  if (Object.keys(found).length === 0) throw new Error(`No CSS for ${selector}`);
  return found;
}

/**
 * Follows var(--x), and a utility's var(--tw-x, var(--y)) fallback, through the theme.
 * Stops at a Tailwind palette colour, returned by name ("zinc-400"), or at a plain value.
 */
function resolveToken(value: string): string {
  const css = build([]);
  let v = value.trim();
  for (let i = 0; i < 6; i++) {
    const m = /^var\((--[\w-]+)(?:,\s*(.+))?\)$/.exec(v);
    if (!m) break;
    const palette = /^--color-([a-z]+-\d+)$/.exec(m[1]);
    if (palette) return palette[1];
    // A utility's own --tw-* variable is unset unless another class sets it, so read its fallback.
    const def = m[1].startsWith("--tw-") ? null : new RegExp(`${escapeRegExp(m[1])}:\\s*([^;]+);`).exec(css);
    if (def) v = def[1].trim();
    else if (m[2]) v = m[2].trim();
    else break;
  }
  return v;
}

describe("colour roles", () => {
  it.each([
    ["bg-card", "background-color", "zinc-900"],
    ["bg-raised", "background-color", "zinc-800"],
    ["bg-pressed", "background-color", "zinc-700"],
    ["border-line", "border-color", "zinc-700"],
    ["border-hairline", "border-color", "rgb(255 255 255 / 6%)"],
    ["text-ink", "color", "zinc-50"],
    ["text-sub", "color", "zinc-300"],
    ["text-meta", "color", "zinc-400"],
    ["text-disabled", "color", "zinc-600"],
    ["bg-action", "background-color", "emerald-500"],
    ["text-action-ink", "color", "zinc-950"],
    ["text-action-text", "color", "emerald-400"],
    ["text-win", "color", "emerald-400"],
    ["text-loss", "color", "rose-400"],
    ["text-warn", "color", "amber-400"],
    ["bg-danger", "background-color", "rose-600"],
    ["text-gold", "color", "amber-400"],
    ["text-silver", "color", "zinc-300"],
    ["text-bronze", "color", "amber-600"],
  ])("%s is %s %s", (cls, property, colour) => {
    expect(resolveToken(declarationsOf(cls)[property])).toBe(colour);
  });

  it("keeps the background zinc-950, as today", () => {
    expect(resolveToken(declarationsOf("bg-background")["background-color"]).toLowerCase()).toBe("#09090b");
  });

  it("puts green behind something on a card at 14%", () => {
    expect(build(["bg-action/14"])).toMatch(/\.bg-action\\\/14 \{[\s\S]*?var\(--color-action\) 14%/);
  });
});

describe("type styles: one class gives the size, line height, weight and tracking", () => {
  it.each([
    ["text-title", "26px", "32px", "700", "-0.01em"],
    ["text-headline", "18px", "24px", "600", "0em"],
    ["text-body", "16px", "24px", "400", "0em"],
    ["text-small", "14px", "20px", "400", "0em"],
    ["text-caption", "13px", "18px", "400", "0em"],
    ["text-label", "12px", "16px", "600", "0.08em"],
    ["text-big", "56px", "59px", "700", "-0.02em"],
    ["text-number", "20px", "28px", "700", "0em"],
  ])("%s is %s on %s, weight %s, tracking %s", (cls, size, line, weight, tracking) => {
    const d = declarationsOf(cls);
    expect({
      size: resolveToken(d["font-size"]),
      line: resolveToken(d["line-height"]),
      weight: resolveToken(d["font-weight"]),
      tracking: resolveToken(d["letter-spacing"]),
    }).toEqual({ size, line, weight, tracking });
  });

  it("writes labels in capitals", () => {
    expect(declarationsOf("text-label")["text-transform"]).toBe("uppercase");
  });

  it.each(["text-big", "text-number"])("gives %s even-width digits", (cls) => {
    expect(declarationsOf(cls)["font-variant-numeric"]).toBe("tabular-nums");
  });
});

describe("corners", () => {
  it.each([
    ["rounded-control", "12px"],
    ["rounded-card", "16px"],
    ["rounded-sheet", "24px"],
    ["rounded-t-sheet", "24px"],
  ])("%s is %s", (cls, size) => {
    const d = declarationsOf(cls);
    const radius = d["border-radius"] ?? d["border-top-left-radius"];
    expect(resolveToken(radius)).toBe(size);
  });
});

describe("the card: one class", () => {
  it("is zinc-900 with the hairline edge, 16px corners and 16px inside", () => {
    const d = declarationsOf("card");
    expect({
      fill: resolveToken(d["background-color"]),
      edge: d["--tw-inset-ring-shadow"].replace("var(--color-hairline)", resolveToken("var(--color-hairline)")),
      corners: resolveToken(d["border-radius"]),
      inside: resolveToken(d["padding"]),
    }).toEqual({
      fill: "zinc-900",
      edge: "inset 0 0 0 1px rgb(255 255 255 / 6%)",
      corners: "16px",
      inside: "16px",
    });
  });

  it("keeps its hairline edge under a menu's shadow or a chosen card's ring (#117)", () => {
    const card = declarationsOf("card");
    expect(card["--tw-inset-ring-shadow"]).toBe("inset 0 0 0 1px var(--color-hairline)");
    expect(card["box-shadow"]).toContain("var(--tw-inset-ring-shadow)");
    // A shadow or a ring adds itself to the card's box-shadow, the hairline still in it.
    for (const added of ["shadow-lg", "ring-1"]) {
      const d = declarationsOf(added);
      expect(d["--tw-inset-ring-shadow"]).toBeUndefined();
      expect(d["box-shadow"]).toContain("var(--tw-inset-ring-shadow)");
    }
  });
});

describe("on a phone", () => {
  it("keeps every input's words at 16px, ahead of any smaller size a screen gives it, so iOS doesn't zoom in (#119)", () => {
    const css = build(["text-sm"]);
    const rule = /@media \(max-width: 640px\) \{\s*input, select, textarea \{\s*font-size: 16px;\s*\}\s*\}/.exec(css);
    expect(rule).not.toBeNull();
    // Outside Tailwind's layers, so it wins over text-sm, which is in one.
    const before = css.slice(0, rule!.index);
    expect(before.split("{").length).toBe(before.split("}").length);
  });
});
