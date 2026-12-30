/**
 * Vector's app address is vectorbyvektra.com (#131), written once in the code.
 * The old vector.app address appears nowhere. vektrahq.com is the brand's own
 * site, not the app's address, so it is left alone.
 */

import fs from "node:fs";
import path from "node:path";
import { APP_ADDRESS } from "./app-address";

const ROOT = path.join(__dirname, "..");
const SKIP = new Set(["node_modules", ".next", "generated"]);

function codeFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return SKIP.has(entry.name) ? [] : codeFiles(full);
    if (!/\.(tsx?|css|json)$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) return [];
    return [full];
  });
}

const files = ["app", "components", "lib", "public"].flatMap((dir) => codeFiles(path.join(ROOT, dir)));
const within = (needle: string) =>
  files.filter((f) => fs.readFileSync(f, "utf8").includes(needle)).map((f) => path.relative(ROOT, f).split(path.sep).join("/"));

it("is vectorbyvektra.com", () => {
  expect(APP_ADDRESS).toBe("vectorbyvektra.com");
});

it("is written once in the code", () => {
  expect(within("vectorbyvektra.com")).toEqual(["lib/app-address.ts"]);
});

it("leaves the old vector.app address nowhere", () => {
  expect(within("vector.app")).toEqual([]);
});
