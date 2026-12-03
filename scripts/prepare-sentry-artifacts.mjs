#!/usr/bin/env node

import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { isJavaScriptMap, runtimeDebugId, walkFiles } from "./sentry-asset-identity.mjs";

const source = resolve(process.argv[2] ?? ".output/public/assets");
const target = resolve(process.argv[3] ?? "/tmp/sentry-artifacts/assets");

if (source === target || source.startsWith(target + sep) || target.startsWith(source + sep)) {
  throw new Error("Served and upload asset directories must be separate");
}
const maps = walkFiles(source).filter(isJavaScriptMap);
if (!maps.length) throw new Error(`No JavaScript source maps found in ${source}`);

rmSync(target, { recursive: true, force: true });
mkdirSync(dirname(target), { recursive: true });
cpSync(source, target, { recursive: true });

for (const originalMap of maps) {
  const file = relative(source, originalMap);
  const targetMap = resolve(target, file);
  const js = readFileSync(originalMap.slice(0, -4), "utf8");
  const map = JSON.parse(readFileSync(originalMap, "utf8"));
  const id = runtimeDebugId(js, file);
  // Only metadata changes. The mappings and both copies of the JS stay intact.
  for (const existing of [map.debug_id, map.debugId]) {
    if (existing != null && existing !== id) {
      throw new Error(`Runtime/source map Debug ID mismatch in ${file}`);
    }
  }
  map.debug_id = id;
  map.debugId = id;
  writeFileSync(targetMap, `${JSON.stringify(map)}\n`);
}

console.log(`Prepared ${maps.length} private Sentry source maps without rewriting JavaScript`);
