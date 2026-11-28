import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const files = [
  "src/app/not-found.tsx",
  "src/app/significados/tarot/[slug]/page.tsx",
  "src/app/tiradas/[slug]/page.tsx",
];

test("missing routes and unsupported dynamic slugs are excluded from search", async () => {
  const sources = await Promise.all(files.map(file => readFile(new URL(`../${file}`, import.meta.url), "utf8")));
  assert.match(sources[0], /robots:\s*\{\s*index:\s*false,\s*follow:\s*true\s*\}/);
  assert.match(sources[1], /if \(!card\) return \{ robots: \{ index: false, follow: true \} \};/);
  assert.match(sources[2], /if \(!spread \|\| !isPremiumSpreadType\(spread\.type\)\) \{\s*return \{ robots: \{ index: false, follow: true \} \};/);
});
