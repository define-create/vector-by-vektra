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

/** "a: 1; b: 2" as { a: "1", b: "2" }, comments left out. */
function parseDeclarations(body: string, into: Record<string, string> = {}): Record<string, string> {
  for (const d of body.replace(/\/\*[\s\S]*?\*\//g, "").split(";")) {
    const i = d.indexOf(":");
    if (i > 0) into[d.slice(0, i).trim()] = d.slice(i + 1).trim();
  }
  return into;
}

/** The declarations Tailwind writes for one class, merged across its rules. */
function declarationsOf(cls: string): Record<string, string> {
  const css = build([cls]);
  const selector = "." + cls.replace(/\//g, "\\/");
  const found: Record<string, string> = {};
  for (const m of css.matchAll(new RegExp(`${escapeRegExp(selector)}\\s*\\{([^{}]*)\\}`, "g"))) parseDeclarations(m[1], found);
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
  /** Every type size a screen can give an input: Tailwind's and the Vector style's. */
  const SIZES = [
    "text-xs", "text-sm", "text-base", "text-lg", "text-xl", "text-2xl", "text-3xl",
    "text-label", "text-caption", "text-small", "text-body", "text-headline", "text-number", "text-title", "text-big",
  ];

  /** A type size's font size in px, from the theme Tailwind compiles. */
  function pxOf(cls: string): number {
    const css = build([cls]);
    let value = declarationsOf(cls)["font-size"];
    for (let i = 0; i < 4; i++) {
      const m = /^var\((--[\w-]+)\)$/.exec(value);
      if (!m) break;
      value = new RegExp(`${escapeRegExp(m[1])}:\\s*([^;]+);`).exec(css)![1].trim();
    }
    const n = /^([\d.]+)(px|rem)$/.exec(value);
    if (!n) throw new Error(`No size for ${cls}: ${value}`);
    return n[2] === "rem" ? Number(n[1]) * 16 : Number(n[1]);
  }

  /** The @layer a place in the stylesheet sits in, or null outside every layer. */
  function layerAt(css: string, index: number): string | null {
    const open: (string | null)[] = [];
    for (const m of css.slice(0, index).matchAll(/(@layer\s+([\w-]+)\s*)?\{|\}/g)) {
      if (m[0] === "}") open.pop();
      else open.push(m[2] ?? null);
    }
    return open.filter(Boolean).pop() ?? null;
  }

  /** The phone rules for inputs: each one's selector and where it sits. */
  function phoneRules() {
    const css = build(SIZES);
    return [...css.matchAll(/@media \(max-width: 640px\) \{\s*([^{}]*(?:input|select|textarea)[^{}]*)\{\s*font-size: 16px;\s*\}/g)].map((m) => ({
      selector: m[1].trim(),
      layer: layerAt(css, m.index!),
    }));
  }

  it("gives every input 16px words by default, below every size a screen gives it (#119)", () => {
    expect(phoneRules()).toContainEqual({ selector: "input, select, textarea", layer: "base" });
  });

  it("lifts any size under 16px on an input to 16px, so iOS doesn't zoom in, and leaves larger ones (#119)", () => {
    const lifting = phoneRules().filter((rule) => rule.layer === null);
    expect(lifting).toHaveLength(1);
    const small = SIZES.filter((cls) => pxOf(cls) < 16).sort();
    expect(small).toEqual(["text-caption", "text-label", "text-sm", "text-small", "text-xs"]);
    for (const cls of SIZES) {
      const lifted = lifting[0].selector.includes(`.${cls},`) || lifting[0].selector.includes(`.${cls})`);
      expect([cls, lifted]).toEqual([cls, small.includes(cls)]);
    }
  });
});

describe("Enter Match's two colour sets (#145)", () => {
  /** The variables one rule of the stylesheet sets, as written. */
  function variablesOf(selector: string): Record<string, string> {
    const css = readFileSync(path.join(__dirname, "globals.css"), "utf8");
    const m = new RegExp(`(?:^|\\n)${escapeRegExp(selector)}\\s*\\{([^{}]*)\\}`).exec(css);
    if (!m) throw new Error(`No rule for ${selector}`);
    return parseDeclarations(m[1]);
  }

  // The guide's table, in Tailwind's colours: zinc-400 #a1a1aa, zinc-600 #52525b, zinc-900 #18181b,
  // zinc-100 #f4f4f5, zinc-800 #27272a, zinc-200 #e4e4e7, zinc-950 #09090b, emerald-950 #022c22,
  // emerald-50 #ecfdf5, emerald-900 #064e3b, emerald-100 #d1fae5, emerald-400 #34d399, emerald-700 #047857,
  // zinc-700 #3f3f46.
  it.each([
    ["the edge of a tile, row, card or court pill", "--em-edge", "#a1a1aa", "#52525b"],
    ["the fill of a tile, row or card", "--em-fill", "#18181b", "#f4f4f5"],
    ["a name pill on a court", "--em-pill", "#27272a", "#e4e4e7"],
    ["the court", "--em-court", "#022c22", "#ecfdf5"],
    ["the kitchen", "--em-kitchen", "#064e3b", "#d1fae5"],
    ["court lines and the net", "--em-court-line", "#e4e4e7", "#09090b"],
    ["the glow", "--em-glow", "rgb(52 211 153 / 0.28)", "rgb(4 120 87 / 0.22)"],
    ["the chosen segment of a segmented control (#146)", "--em-chosen", "#3f3f46", "#e4e4e7"],
  ])("%s: %s is %s in dark and %s in light", (_job, variable, dark, light) => {
    expect(variablesOf(".enter-screen")[variable]).toBe(dark);
    expect(variablesOf('.enter-screen[data-scheme="light"]')[variable]).toBe(light);
  });
});
