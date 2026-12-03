#!/usr/bin/env node

import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { spawnSync } from "node:child_process";
import { isJavaScript, isJavaScriptMap, runtimeDebugId, walkFiles } from "./sentry-asset-identity.mjs";

const upload = process.argv[2] ?? "/tmp/sentry-artifacts/assets";
const served = process.argv[3] ?? ".output/public/assets";
const uploadFiles = walkFiles(upload).map((file) => relative(upload, file));
const servedFiles = walkFiles(served).map((file) => relative(served, file));
if (servedFiles.some((file) => file.endsWith(".map"))) {
  throw new Error("A source map was found in the public asset tree");
}

const jsFiles = uploadFiles.filter(isJavaScript);
const maps = uploadFiles.filter(isJavaScriptMap);
if (!jsFiles.length || !maps.length) throw new Error("Missing upload JavaScript or source maps");
if (JSON.stringify(jsFiles.toSorted()) !== JSON.stringify(servedFiles.filter(isJavaScript).toSorted())) {
  throw new Error("The served and upload JavaScript file lists differ");
}

for (const file of jsFiles) {
  const uploadPath = join(upload, file);
  const bytes = readFileSync(uploadPath);
  if (!bytes.equals(readFileSync(join(served, file)))) {
    throw new Error(`Served and upload JavaScript differ: ${file}`);
  }

  const check = spawnSync(process.execPath, file.endsWith(".cjs")
    ? ["--check", uploadPath]
    : ["--input-type=module", "--check"], { input: bytes, encoding: "utf8" });
  if (check.status !== 0) {
    throw new Error(`JavaScript syntax validation failed for ${file}: ${check.stderr?.slice(0, 1000)}`);
  }

  const isWorkerBundle = /[.-]worker-[\w-]{8,}\.js$/.test(file);
  const referencesMap = /^\/\/[#@]\s*sourceMappingURL=(?!data:)/m.test(bytes.toString());
  if ((isWorkerBundle || referencesMap) && !existsSync(`${uploadPath}.map`)) {
    throw new Error(`Missing referenced private source map for ${file}`);
  }
}

for (const file of maps) {
  const js = readFileSync(join(served, file.slice(0, -4)), "utf8");
  const id = runtimeDebugId(js, file);
  const map = JSON.parse(readFileSync(join(upload, file), "utf8"));
  if (map.debug_id !== id || map.debugId !== id) {
    throw new Error(`Runtime/source map Debug ID mismatch in ${file}`);
  }
}

console.log(`Validated ${jsFiles.length} served JavaScript files against the upload and ${maps.length} private source maps`);
