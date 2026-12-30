/**
 * Vector's app address is vectorbyvektra.com (#131), written once in the code.
 * The old vector.app address appears nowhere. vektrahq.com is the brand's own
 * site, not the app's address, so it is left alone.
 */

import fs from "node:fs";
import path from "node:path";
import { filesUnder, fromRoot, ROOT } from "@/lib/testing/screen-files";
import { APP_ADDRESS } from "./app-address";

const files = ["app", "components", "lib", "public"].flatMap((dir) => filesUnder(path.join(ROOT, dir), /\.(tsx?|css|json)$/));
const filesContaining = (text: string) => files.filter((f) => fs.readFileSync(f, "utf8").includes(text)).map(fromRoot);

it("is vectorbyvektra.com", () => {
  expect(APP_ADDRESS).toBe("vectorbyvektra.com");
});

it("is written once in the code", () => {
  expect(filesContaining("vectorbyvektra.com")).toEqual(["lib/app-address.ts"]);
});

it("leaves the old vector.app address nowhere", () => {
  expect(filesContaining("vector.app")).toEqual([]);
});
