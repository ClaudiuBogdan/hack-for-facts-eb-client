#!/usr/bin/env node

import { readdirSync, statSync, existsSync, readFileSync } from "node:fs";
import { basename, join, sep } from "node:path";
import { spawnSync } from "node:child_process";
import ts from "typescript";

const outputDir = process.argv[2] ?? ".output";
const serverEntry = join(outputDir, "server", "index.mjs");
const assetsDir = join(outputDir, "public", "assets");
const jsExtensions = new Set([".js", ".mjs", ".cjs"]);

// The local-only prototyping surface (docs/design/prototyping.md) must never
// reach a build artifact. Markers are literal, never assembled from parts: an
// assembled string exists at runtime but cannot be found by a text search, so
// the check would silently pass. The path and filename checks generalise beyond
// the marked modules, since Rolldown keeps module paths in sourcemaps and names
// chunks after module basenames.
const developmentMarkers = [
  "TRANSPARENTA_DEV_SURFACE_HARNESS_MUST_NOT_SHIP",
  "TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP",
];
const developmentSourcePath = "src/development/";
// The three route stubs are named `development*` and are expected to ship.
const developmentFileName = /prototype|harness/i;
const scannedExtensions = [".js", ".mjs", ".cjs", ".css", ".html", ".json", ".map"];

function fail(message) {
  console.error(message);
  process.exit(1);
}

function walkFiles(directory) {
  const files = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...walkFiles(path));
    } else if (entry.isFile()) {
      files.push(path);
    }
  }

  return files;
}

function hasJavaScriptExtension(file) {
  return [...jsExtensions].some((extension) => file.endsWith(extension));
}

function writeLimitedOutput(stream, output) {
  if (!output) return;
  const maxLength = 4000;
  stream.write(output.length > maxLength ? `${output.slice(0, maxLength)}\n... output truncated ...\n` : output);
}

function checkJavaScriptSyntax(file) {
  const isBrowserAsset = file.startsWith(`${assetsDir}${sep}`) && file.endsWith(".js");
  const args = isBrowserAsset
    ? ["--input-type=module", "--check"]
    : ["--check", file];
  const result = spawnSync(process.execPath, args, {
    encoding: "utf8",
    input: isBrowserAsset ? readFileSync(file, "utf8") : undefined,
  });

  if (result.status !== 0) {
    writeLimitedOutput(process.stdout, result.stdout);
    writeLimitedOutput(process.stderr, result.stderr);
    fail(`JavaScript syntax validation failed for ${file}`);
  }
}

if (!existsSync(serverEntry)) {
  fail(`Missing server entry: ${serverEntry}`);
}

if (!existsSync(assetsDir) || !statSync(assetsDir).isDirectory()) {
  fail(`Missing assets directory: ${assetsDir}`);
}

const assetFiles = walkFiles(assetsDir);
const javascriptFiles = assetFiles.filter(hasJavaScriptExtension);
const outputJavaScriptFiles = walkFiles(outputDir).filter(hasJavaScriptExtension);

if (javascriptFiles.length === 0) {
  fail(`No JavaScript assets found under ${assetsDir}`);
}

for (const file of outputJavaScriptFiles) {
  checkJavaScriptSyntax(file);
}

// Safari reads a look-behind in a pattern only from 16.4 (March 2023). An older one, which the build supports
// (`build.target` in vite.config.ts), refuses the whole file that holds one as a literal: with the first script of a page
// every button and menu is dead. A pattern put together in a string is read only when it is used, so the text alone is no
// proof: the file is parsed.
const lookBehind = /\(\?<[=!]/;
// An escaped bracket and the characters of a class are no group.
const holdsLookBehind = (literal) => lookBehind.test(literal.replace(/\\./gsu, "").replace(/\[[^\]]*\]/gu, ""));
const publicJavaScriptFiles = outputJavaScriptFiles.filter((file) => file.startsWith(join(outputDir, "public") + sep));
const unreadablePatterns = publicJavaScriptFiles.flatMap((file) => {
  const contents = readFileSync(file, "utf8");
  if (!lookBehind.test(contents)) return [];
  const found = [];
  const visit = (node) => {
    if (ts.isRegularExpressionLiteral(node) && holdsLookBehind(node.text)) found.push(`${file}: ${node.text.slice(0, 120)}`);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(file, contents, ts.ScriptTarget.ESNext, false, ts.ScriptKind.JS));
  return found;
});

if (unreadablePatterns.length > 0) {
  fail(`Browser JavaScript holds a look-behind that Safari before 16.4 cannot read:\n${unreadablePatterns.join("\n")}\nWrite the pattern so that it takes the character before it along, in a group.`);
}

const scannedFiles = walkFiles(outputDir).filter((file) =>
  scannedExtensions.some((extension) => file.endsWith(extension)),
);

const developmentFailures = [];

for (const file of scannedFiles) {
  const base = file.slice(file.lastIndexOf(sep) + 1);
  if (developmentFileName.test(base)) {
    developmentFailures.push(`${file}: emitted file is named after a prototype or the harness`);
  }

  const contents = readFileSync(file, "utf8");

  // Markers are checked everywhere, sourcemaps included: if harness or prototype
  // code were ever compiled in, its text would appear in `sourcesContent`.
  for (const marker of developmentMarkers) {
    if (contents.includes(marker)) {
      developmentFailures.push(`${file}: contains the development marker ${marker}`);
    }
  }

  if (file.endsWith(".map")) {
    // A sourcemap legitimately carries the route stubs' own source text, which
    // contains the literal `import.meta.glob('/src/development/…')` pattern. That
    // is the guard working, not a leak. What must never appear is a
    // `src/development/**` module in `sources`, which would mean it was compiled
    // into the bundle.
    let sources;
    try {
      sources = JSON.parse(contents).sources;
    } catch {
      developmentFailures.push(`${file}: sourcemap is not valid JSON`);
      continue;
    }
    for (const source of sources ?? []) {
      if (String(source).includes(developmentSourcePath)) {
        developmentFailures.push(`${file}: sourcemap lists ${source}`);
      }
    }
    continue;
  }

  if (contents.includes(developmentSourcePath)) {
    developmentFailures.push(`${file}: references ${developmentSourcePath}`);
  }
}

if (developmentFailures.length > 0) {
  for (const failure of developmentFailures) {
    console.error(failure);
  }
  fail(
    `The local-only /development surface leaked into ${outputDir}. ` +
      "It must never ship. See docs/design/prototyping.md.",
  );
}

// The share cards of places read the country's shapes from the built public folder (src/server/share-images/places-file.ts).
// Without them the pictures only lose their maps, which nothing else would notice.
const shapesFile = join(outputDir, "public", "assets", "share", "places.json");
let shapes = {};
try {
  shapes = JSON.parse(readFileSync(shapesFile, "utf8"));
} catch {
  // Missing or cut: counted as no shapes.
}
if (Object.keys(shapes.localities ?? {}).length < 3_000 || Object.keys(shapes.counties ?? {}).length < 42) {
  fail(`${shapesFile}: the share cards' shapes of all localities and counties are missing or incomplete (yarn share:places).`);
}

// The landing inlines the global stylesheet: the server bundle carries it as a
// string (`src/index.css?inline`, see `AppHeadContent`), compiled apart from the
// linked file (`?url`) every other page loads. The two must stay the same
// sheet, and the string must never reach the browser's JavaScript. Rolldown
// writes the string as a double-quoted literal; if it ever writes it another
// way, this check fails rather than passing without having compared anything.
const inlineStylesheetLiteral = /"\/\*! tailwindcss v(?:[^"\\\n]|\\.)*"/g;
const serverDir = join(outputDir, "server");
const publicDir = join(outputDir, "public");
const serverJavaScriptFiles = outputJavaScriptFiles.filter((file) => file.startsWith(`${serverDir}${sep}`));
const inlineStylesheets = serverJavaScriptFiles.flatMap((file) =>
  [...readFileSync(file, "utf8").matchAll(inlineStylesheetLiteral)].map((match) => ({ file, css: JSON.parse(match[0]) })),
);
if (inlineStylesheets.length === 0) {
  fail("The server bundle holds no inlined Tailwind stylesheet (src/index.css?inline in AppHeadContent).");
}
const linkedStylesheets = assetFiles.filter((file) => file.endsWith(".css")).map((file) => readFileSync(file, "utf8").trimEnd());
for (const { file, css } of inlineStylesheets) {
  if (!linkedStylesheets.includes(css.trimEnd())) {
    fail(`${file}: the inlined landing stylesheet differs from every emitted stylesheet; the ?inline and ?url builds of src/index.css have drifted apart.`);
  }
  // Inline, a relative address resolves against the page, not /assets/.
  const relativeUrls = [...css.matchAll(/url\(\s*["']?([^"')\s]*)/g)]
    .map((match) => match[1])
    .filter((url) => !/^(?:\/|data:|https?:|#)/.test(url));
  if (relativeUrls.length > 0) {
    fail(`${file}: the inlined landing stylesheet has relative addresses, which resolve against the page once inlined: ${relativeUrls.slice(0, 5).join(", ")}`);
  }
}
// Every inlined sheet, in any JavaScript the browser can fetch.
const publicJavaScript = outputJavaScriptFiles
  .filter((file) => file.startsWith(`${publicDir}${sep}`))
  .map((file) => ({ file, contents: readFileSync(file, "utf8") }));
for (const { css } of inlineStylesheets) {
  const probe = css.slice(0, 200);
  const escapedProbe = JSON.stringify(probe).slice(1, -1);
  for (const { file, contents } of publicJavaScript) {
    if (contents.includes(probe) || contents.includes(escapedProbe)) {
      fail(`${file}: browser JavaScript carries the inlined stylesheet, which only the server may hold.`);
    }
  }
}

// The page server has no server functions: pages read the API, and an endpoint of
// our own is a route (`src/routes`). The framework writes them into one table in
// the server bundle, so an entry there is a new public endpoint and needs a
// decision first. If the table is ever written another way, this check fails
// rather than passing without having looked at it.
const serverFunctionTables = serverJavaScriptFiles
  .filter((file) => readFileSync(file, "utf8").includes("function getServerFnById("))
  .map((file) => ({
    file,
    empty: /\bmanifest(?:\$\d+)? = \{\s*\};?\s*(?:async )?function getServerFnById\(/.test(readFileSync(file, "utf8")),
  }));
if (serverFunctionTables.length === 0) {
  fail("The server bundle holds no table of server functions; see how the framework writes it now and update this check.");
}
for (const { file, empty } of serverFunctionTables) {
  if (!empty) {
    fail(`${file}: the table of server functions is not empty. Use a route instead, or ask for a decision first.`);
  }
}

// Vite writes beside every dynamic import the files to preload for it. Files the entry imports are left out of these
// lists (config/script-chain-plugin.ts): a browser has loaded them before any code runs, and naming them cost every
// page 12 KB. The server bundle holds the entry's files as the build collected them. If either is ever written another
// way, this check fails rather than passing without having compared anything.
const fileNames = (list) => [...list.matchAll(/["'`]([^"'`]+)["'`]/g)].map((match) => basename(match[1]));
const loadedWithEntry = new Set(
  serverJavaScriptFiles.flatMap((file) => [...readFileSync(file, "utf8").matchAll(/"?entryGraph"?:\s*\[([^\]]*)\]/g)].flatMap((match) => fileNames(match[1]))),
);
if (loadedWithEntry.size === 0) {
  fail("The server bundle holds no script chain with the entry's files (config/script-chain-plugin.ts).");
}
const preloadLists = publicJavaScript.flatMap(({ file, contents }) => [...contents.matchAll(/__vite__mapDeps=[^[]*\[([^\]]*)\]/g)].map((match) => ({ file, names: fileNames(match[1]) })));
if (!preloadLists.some(({ names }) => names.length > 0)) {
  fail("The browser's JavaScript holds no preload lists; see how Vite writes them now and update this check.");
}
for (const { file, names } of preloadLists) {
  const again = names.filter((name) => loadedWithEntry.has(name));
  if (again.length > 0) {
    fail(`${file}: its preload list names ${again.length} file(s) the entry has already loaded: ${again.slice(0, 5).map((name) => `assets/${name}`).join(", ")}`);
  }
}

console.log(`Validated ${outputJavaScriptFiles.length} JavaScript files in ${outputDir}`);
console.log(`Checked ${inlineStylesheets.length} inlined stylesheet(s) against the emitted CSS`);
console.log(`Checked ${scannedFiles.length} files for /development leakage`);
console.log(`Checked ${serverFunctionTables.length} table(s) of server functions: empty`);
