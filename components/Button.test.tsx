/**
 * Vector's buttons (#116, docs/design.md): Main, Secondary, Quiet and Destructive, each in a
 * Small size too, and the round icon button. Every screen draws its buttons with these.
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";
import fs from "fs";
import path from "path";
import React from "react";
import ts from "typescript";
import { fireEvent, render, screen } from "@testing-library/react";
import { Button, ButtonLink, IconButton } from "./Button";

const classesOf = (el: HTMLElement) => el.className.split(/\s+/);

describe("a button", () => {
  it("is 48px tall, with 12px corners and 16px semibold words", () => {
    render(<Button kind="main">Save</Button>);
    expect(classesOf(screen.getByRole("button", { name: "Save" }))).toEqual(
      expect.arrayContaining(["min-h-12", "rounded-control", "text-base", "font-semibold"]),
    );
  });

  it("grows, centred, when its words need a second line, rather than spilling out", () => {
    render(<Button kind="main">{"Keep your own Club's results — join Vector"}</Button>);
    const classes = classesOf(screen.getByRole("button"));
    expect(classes).toEqual(expect.arrayContaining(["min-h-12", "py-2", "text-center"]));
    expect(classes.filter((c) => /^h-\d/.test(c))).toEqual([]);
  });

  it("Main is emerald with dark words, a shade darker when pressed", () => {
    render(<Button kind="main">Save</Button>);
    expect(classesOf(screen.getByRole("button", { name: "Save" }))).toEqual(
      expect.arrayContaining(["bg-action", "text-action-ink", "active:bg-emerald-600"]),
    );
  });

  it("Secondary is zinc-800 with light words, zinc-700 when pressed", () => {
    render(<Button kind="secondary">Not now</Button>);
    expect(classesOf(screen.getByRole("button", { name: "Not now" }))).toEqual(
      expect.arrayContaining(["bg-raised", "text-ink", "active:bg-pressed"]),
    );
  });

  it("Destructive is rose-600 with white words, a shade darker when pressed", () => {
    render(<Button kind="destructive">Void Match</Button>);
    expect(classesOf(screen.getByRole("button", { name: "Void Match" }))).toEqual(
      expect.arrayContaining(["bg-danger", "text-white", "active:bg-rose-700"]),
    );
  });

  it("Quiet has no fill, green words and a 44px height", () => {
    render(<Button kind="quiet">See all</Button>);
    const quiet = classesOf(screen.getByRole("button", { name: "See all" }));
    expect(quiet).toEqual(expect.arrayContaining(["text-action-text", "min-h-11", "text-base", "font-semibold"]));
    expect(quiet.filter((c) => /^bg-/.test(c))).toEqual([]);
  });
});

describe("placement", () => {
  it("is full width at the bottom of a form or sheet", () => {
    render(<Button kind="main" full>Save</Button>);
    expect(classesOf(screen.getByRole("button", { name: "Save" }))).toContain("w-full");
  });

  it("is inline everywhere else", () => {
    render(<Button kind="main">Save</Button>);
    const inline = classesOf(screen.getByRole("button", { name: "Save" }));
    expect(inline).toContain("inline-flex");
    expect(inline).not.toContain("w-full");
  });

  it("takes a screen's spacing beside its own look", () => {
    render(<Button kind="secondary" className="mt-4 flex-1">Cancel</Button>);
    expect(classesOf(screen.getByRole("button", { name: "Cancel" }))).toEqual(
      expect.arrayContaining(["mt-4", "flex-1", "bg-raised", "min-h-12"]),
    );
  });
});

describe("a link that looks like a button", () => {
  it("goes where it says, in its kind's look", () => {
    render(<ButtonLink kind="main" full href="/enter">Record a Match</ButtonLink>);
    const link = screen.getByRole("link", { name: "Record a Match" });
    expect(link).toHaveAttribute("href", "/enter");
    expect(classesOf(link)).toEqual(expect.arrayContaining(["bg-action", "text-action-ink", "min-h-12", "w-full"]));
  });
});

describe("the icon button", () => {
  it("is round, 40px and zinc-800, with a light icon and a name for screen readers", () => {
    render(<IconButton label="Feedback"><svg data-testid="icon" /></IconButton>);
    const button = screen.getByRole("button", { name: "Feedback" });
    expect(classesOf(button)).toEqual(
      expect.arrayContaining(["h-10", "w-10", "rounded-full", "bg-raised", "text-zinc-200", "active:bg-pressed"]),
    );
    expect(button).toContainElement(screen.getByTestId("icon"));
  });

  it("can't be tapped when disabled", () => {
    const tapped = jest.fn();
    render(<IconButton label="Feedback" disabled onClick={tapped}><svg /></IconButton>);
    fireEvent.click(screen.getByRole("button", { name: "Feedback" }));
    expect(tapped).not.toHaveBeenCalled();
  });
});

describe("a Small button", () => {
  it.each(["main", "secondary", "quiet", "destructive"] as const)(
    "%s is 36px tall, with 14px words and 10px corners, and still a 44px tap",
    (kind) => {
      render(<Button kind={kind} small>Approve</Button>);
      const small = classesOf(screen.getByRole("button", { name: "Approve" }));
      expect(small).toEqual(expect.arrayContaining(["min-h-9", "py-1.5", "text-sm", "rounded-[10px]", "font-semibold"]));
      expect(small).not.toEqual(expect.arrayContaining(["min-h-12"]));
      expect(small).not.toEqual(expect.arrayContaining(["min-h-11"]));
      // The tap area: 4px more above and below, 36 + 8 = 44.
      expect(small).toEqual(expect.arrayContaining(["relative", "after:absolute", "after:inset-x-0", "after:-inset-y-1"]));
    },
  );

  it("keeps its kind's colours", () => {
    render(<Button kind="main" small>Approve</Button>);
    expect(classesOf(screen.getByRole("button", { name: "Approve" }))).toEqual(
      expect.arrayContaining(["bg-action", "text-action-ink"]),
    );
  });
});

describe("a disabled button", () => {
  it.each(["main", "secondary", "destructive"] as const)("%s turns zinc-800 with zinc-600 words, and can't be tapped", (kind) => {
    const tapped = jest.fn();
    render(<Button kind={kind} disabled onClick={tapped}>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    fireEvent.click(button);
    expect(tapped).not.toHaveBeenCalled();
    expect(button).toBeDisabled();
    expect(classesOf(button)).toEqual(expect.arrayContaining(["disabled:bg-raised", "disabled:text-disabled"]));
  });

  it("Quiet keeps no fill, with zinc-600 words, and can't be tapped", () => {
    const tapped = jest.fn();
    render(<Button kind="quiet" disabled onClick={tapped}>See all</Button>);
    const button = screen.getByRole("button", { name: "See all" });
    fireEvent.click(button);
    expect(tapped).not.toHaveBeenCalled();
    expect(classesOf(button)).toContain("disabled:text-disabled");
    expect(classesOf(button).filter((c) => /bg-/.test(c))).toEqual([]);
  });
});

/* ---- Every screen draws its buttons with these ------------------------------------------------ */

const ROOT = path.join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "generated" ? [] : sourceFiles(full);
    return /\.tsx$/.test(entry.name) && !/\.test\./.test(entry.name) ? [full] : [];
  });
}

/** The look of a button drawn by hand: a main button in white or light grey, or a solid emerald, red or amber fill. */
const HAND_DRAWN = [
  { look: "a light main button", test: (c: string) => /\bbg-(white|zinc-(50|100|200))(?![\w/-])/.test(c) && /\btext-(zinc-9[05]0|black)\b/.test(c) },
  { look: "its own emerald fill", test: (c: string) => /\bbg-(emerald-[56]00|action)(?![\w/-])/.test(c) },
  { look: "its own red fill", test: (c: string) => /\bbg-(rose|red)-[56]00(?![\w/-])/.test(c) },
  { look: "its own amber fill", test: (c: string) => /\bbg-amber-[56]00(?![\w/-])/.test(c) },
];

const BUTTON_TAGS = new Set(["button", "a", "Link"]);

/** The words of every string in a piece of code, following names to the strings they were given in this file. */
function stringsIn(node: ts.Node, consts: Map<string, ts.Node>, seen = new Set<string>()): string {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) return node.text;
  if (ts.isIdentifier(node) && consts.has(node.text) && !seen.has(node.text)) {
    seen.add(node.text);
    return stringsIn(consts.get(node.text)!, consts, seen);
  }
  const parts: string[] = [];
  node.forEachChild((child) => {
    parts.push(stringsIn(child, consts, seen));
  });
  return parts.join(" ");
}

/** Each button, link or button-like link in a file that draws its own look, by line. */
function handDrawnButtons(file: string): string[] {
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const consts = new Map<string, ts.Node>();
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) consts.set(node.name.text, node.initializer);
    node.forEachChild(visit);
  };
  visit(source);
  const check = (node: ts.Node) => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && BUTTON_TAGS.has(node.tagName.getText())) {
      const attrs = node.attributes.properties.filter(ts.isJsxAttribute);
      const named = (n: string) => attrs.find((a) => a.name.getText() === n);
      // A chosen tab, toggle or switch shows a state, not an action: it isn't a button here.
      const chosen = named("aria-current") || named("aria-pressed") || named("aria-checked");
      const className = named("className");
      if (!chosen && className?.initializer) {
        const classes = stringsIn(className.initializer, consts);
        const look = HAND_DRAWN.find((h) => h.test(classes))?.look;
        if (look) found.push(`${path.relative(ROOT, file).replace(/\\/g, "/")}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${look}`);
      }
    }
    node.forEachChild(check);
  };
  check(source);
  return found;
}

describe("every screen", () => {
  it("draws its buttons with the shared kinds; Enter Match keeps its own colours", () => {
    const files = [...sourceFiles(path.join(ROOT, "app")), ...sourceFiles(path.join(ROOT, "components"))]
      .filter((f) => path.relative(ROOT, f).replace(/\\/g, "/") !== "components/Button.tsx")
      // Enter Match draws with its own colours (the --em- ones), light and dark.
      .filter((f) => !fs.readFileSync(f, "utf8").includes("--em-"));
    expect(files.flatMap(handDrawnButtons)).toEqual([]);
  });
});
