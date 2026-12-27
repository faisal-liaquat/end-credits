// Loads the browser scripts that hold no page code, so Node can test them.
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";

for (const name of ["zip", "data", "stats", "sample"]) {
  const url = new URL(`../public/js/${name}.js`, import.meta.url);
  runInThisContext(readFileSync(url, "utf8"), { filename: `${name}.js` });
}

export const EC = globalThis.EC;
