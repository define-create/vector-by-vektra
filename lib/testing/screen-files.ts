// For tests only: what the "every screen" scans read. Each screen file under app/ and components/
// (tests and generated code left out), and each JSX element in it with the classes it is drawn
// with.
//
//   const found = screenFiles().flatMap((file) => elementsIn(file).filter(...).map((el) => el.where));

import fs from "fs";
import path from "path";
import ts from "typescript";

export const ROOT = path.join(__dirname, "..", "..");

/** A file's path from the repo root, with forward slashes. */
export const fromRoot = (file: string) => path.relative(ROOT, file).replace(/\\/g, "/");

function tsxFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "generated" ? [] : tsxFiles(full);
    return /\.tsx$/.test(entry.name) && !/\.test\./.test(entry.name) ? [full] : [];
  });
}

/** Every screen file (.tsx) under app/ and components/. */
export const screenFiles = () => ["app", "components"].flatMap((dir) => tsxFiles(path.join(ROOT, dir)));

/** Enter Match draws with its own colours, the --em- ones, light and dark. */
export const isEnterMatch = (file: string) => fs.readFileSync(file, "utf8").includes("--em-");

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

export type Element = {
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
export function elementsIn(file: string): Element[] {
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const consts = new Map<string, ts.Node>();
  const remember = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) consts.set(node.name.text, node.initializer);
    node.forEachChild(remember);
  };
  remember(source);
  const found: Element[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const attrs = node.attributes.properties.filter(ts.isJsxAttribute);
      const named = (name: string) => attrs.find((a) => a.name.getText() === name);
      const className = named("className")?.initializer;
      found.push({
        tag: node.tagName.getText(),
        where: `${fromRoot(file)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`,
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

/** Every class written in a file's strings, by line, wherever the string is used. */
export function classesWritten(file: string): { cls: string; where: string }[] {
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: { cls: string; where: string }[] = [];
  const visit = (node: ts.Node) => {
    const text =
      ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)
        ? node.text
        : ts.isJsxText(node) ? "" : undefined;
    if (text) {
      const where = `${fromRoot(file)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
      for (const cls of text.split(/\s+/).filter(Boolean)) found.push({ cls: withoutVariants(cls), where });
    }
    node.forEachChild(visit);
  };
  visit(source);
  return found;
}
