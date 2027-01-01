// For tests only: what the "every screen" scans read. Each screen file under app/ and components/
// (tests and generated code left out), each JSX element in it with the classes it is drawn with,
// each class written in it, and each letter size written outside classes.
//
//   const found = screenFiles().flatMap((file) => elementsIn(file).filter(...).map((el) => el.where));

import fs from "fs";
import path from "path";
import ts from "typescript";

export const ROOT = path.join(__dirname, "..", "..");

/** A file's path from the repo root, with forward slashes. */
export const fromRoot = (file: string) => path.relative(ROOT, file).replace(/\\/g, "/");

/** Every file under a folder whose name fits, tests and generated code left out. */
export function filesUnder(dir: string, name: RegExp): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "generated" ? [] : filesUnder(full, name);
    return name.test(entry.name) && !/\.test\./.test(entry.name) ? [full] : [];
  });
}

const underAppAndComponents = (name: RegExp) => ["app", "components"].flatMap((dir) => filesUnder(path.join(ROOT, dir), name));

/** Every screen file (.tsx) under app/ and components/. */
export const screenFiles = () => underAppAndComponents(/\.tsx$/);

/** Every code file (.ts and .tsx) under app/ and components/: the screens, and the pictures and routes beside them. */
export const codeFiles = () => underAppAndComponents(/\.tsx?$/);

/** Enter Match draws with its own colours, the --em- ones, light and dark: its screen and its pieces. */
export const isEnterMatch = (file: string) => /^(components\/enter\/match\/|app\/\(tabs\)\/enter\/page\.tsx$)/.test(fromRoot(file));

/** A file's code, and the "file:line" of a place in it. */
function parse(file: string) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const whereOf = (node: ts.Node) => `${fromRoot(file)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
  return { source, whereOf };
}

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

export type ScreenElement = {
  /** The tag as written: div, button, Link. */
  tag: string;
  /** "file:line", for a test's list of what it found. */
  where: string;
  /** The classes in its className, with each class's variants (sm:, active:) taken off. */
  classes: string[];
  /** Whether it has this attribute, and its value when that is a plain string. */
  attribute: (name: string) => string | true | undefined;
};

const withoutVariants = (cls: string) => cls.slice(cls.lastIndexOf(":") + 1);

/** Each JSX element in a file. */
export function elementsIn(file: string): ScreenElement[] {
  const { source, whereOf } = parse(file);
  const consts = new Map<string, ts.Node>();
  const remember = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) consts.set(node.name.text, node.initializer);
    node.forEachChild(remember);
  };
  remember(source);
  const found: ScreenElement[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const attrs = node.attributes.properties.filter(ts.isJsxAttribute);
      const named = (name: string) => attrs.find((a) => a.name.getText() === name);
      const className = named("className")?.initializer;
      found.push({
        tag: node.tagName.getText(),
        where: whereOf(node),
        classes: className ? stringsIn(className, consts).split(/\s+/).filter(Boolean).map(withoutVariants) : [],
        attribute: (name) => {
          const attr = named(name);
          if (!attr) return undefined;
          return attr.initializer && ts.isStringLiteral(attr.initializer) ? attr.initializer.text : true;
        },
      });
    }
    node.forEachChild(visit);
  };
  visit(source);
  return found;
}

/** A letter size written outside classes: as written ("fontSize: 10", "Wordmark size={12}"), in px, and its "file:line". */
export type WrittenSize = { written: string; px: number; where: string };

/** A size's px, when it is a number, "11px" or "0.7rem" (16px to the rem). */
function pxOf(value: ts.Expression | undefined): number | undefined {
  if (!value) return undefined;
  if (ts.isNumericLiteral(value)) return Number(value.text);
  if (!ts.isStringLiteral(value)) return undefined;
  const size = /^(\d*\.?\d+)(px|rem)$/.exec(value.text);
  return size ? Number(size[1]) * (size[2] === "rem" ? 16 : 1) : undefined;
}

/** An attribute's value: the string, or the code inside the braces. */
const valueOf = (attr: ts.JsxAttribute | undefined) =>
  attr?.initializer && (ts.isJsxExpression(attr.initializer) ? attr.initializer.expression : attr.initializer);

/**
 * Every letter size written outside classes, when it is a number or a px or rem size: a fontSize
 * in a style or a chart's settings, a fontSize on an SVG element, and the Wordmark's size.
 */
export function sizesWritten(file: string): WrittenSize[] {
  const { source, whereOf } = parse(file);
  const found: WrittenSize[] = [];
  const add = (written: string, value: ts.Expression | undefined, node: ts.Node) => {
    const px = pxOf(value);
    if (px !== undefined) found.push({ written, px, where: whereOf(node) });
  };
  const visit = (node: ts.Node) => {
    if (ts.isPropertyAssignment(node) && node.name.getText() === "fontSize") add(`fontSize: ${node.initializer.getText()}`, node.initializer, node);
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const named = (name: string) => node.attributes.properties.filter(ts.isJsxAttribute).find((a) => a.name.getText() === name);
      const fontSize = named("fontSize");
      if (fontSize?.initializer) add(`fontSize=${fontSize.initializer.getText()}`, valueOf(fontSize), node);
      const size = node.tagName.getText() === "Wordmark" ? named("size") : undefined;
      if (size?.initializer) add(`Wordmark size=${size.initializer.getText()}`, valueOf(size), node);
    }
    node.forEachChild(visit);
  };
  visit(source);
  return found;
}

/** A class written in a file: without its variants (sm:, disabled:), as written, and its "file:line". */
export type WrittenClass = { cls: string; written: string; where: string };

/** Every class written in a file's strings, by line, wherever the string is used. */
export function classesWritten(file: string): WrittenClass[] {
  const { source, whereOf } = parse(file);
  const found: WrittenClass[] = [];
  const visit = (node: ts.Node) => {
    const text =
      ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)
        ? node.text
        : ts.isJsxText(node) ? "" : undefined;
    if (text) {
      const where = whereOf(node);
      for (const written of text.split(/\s+/).filter(Boolean)) found.push({ cls: withoutVariants(written), written, where });
    }
    node.forEachChild(visit);
  };
  visit(source);
  return found;
}
