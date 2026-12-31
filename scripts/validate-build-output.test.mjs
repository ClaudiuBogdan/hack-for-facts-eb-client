// The inlined-stylesheet guard of validate-build-output.mjs, on minimal build outputs.
//   node --test scripts/validate-build-output.test.mjs
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "validate-build-output.mjs");
const SHEET = "/*! tailwindcss v4.3.3 | MIT License */\n@layer base{a>b{color:red}}.x{background:url(/assets/x.woff2)}";
const OTHER = "/*! tailwindcss v4.3.3 | other */\n.y{color:blue}";

const codes = (count) => Object.fromEntries(Array.from({ length: count }, (_, index) => [String(index), []]));
const SHAPES = JSON.stringify({ localities: codes(3187), counties: codes(42) });
// The table of server functions as the framework writes it into the server bundle.
const table = (entries) => `var manifest = {${entries}};\nasync function getServerFnById(id, access) {\n\treturn manifest[id];\n}\nexport { getServerFnById };\n`;

function validate(files) {
  const dir = mkdtempSync(join(tmpdir(), "validate-build-"));
  try {
    const all = { "server/index.mjs": "export default 1;\n", "public/assets/entry.js": lists("assets/page.js"), "server/_ssr/chain.mjs": chain("/assets/react.js"), "public/assets/share/places.json": SHAPES, "server/_ssr/ssr.mjs": table(""), ...files };
    for (const [path, contents] of Object.entries(all)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), contents);
    }
    const result = spawnSync(process.execPath, [script, dir], { encoding: "utf8" });
    return { ok: result.status === 0, output: result.stdout + result.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const literal = (css) => `export const css = ${JSON.stringify(css)};\n`;

test("passes when the server's inlined sheet equals an emitted stylesheet", () => {
  const result = validate({ "server/_ssr/router.mjs": literal(SHEET), "public/assets/index-a.css": `${SHEET}\n` });
  assert.ok(result.ok, result.output);
});

test("fails when browser JavaScript holds a look-behind that an older Safari cannot read", () => {
  const sheet = { "server/_ssr/router.mjs": `${literal(SHEET)}export const own = /(?<=a)b/u;\n`, "public/assets/index-a.css": SHEET };
  for (const file of ["public/assets/page.js", "public/worker.js"]) {
    for (const pattern of ["/(?<=a)b/u", "/(?<!a)b/gu"]) {
      const result = validate({ ...sheet, [file]: `export const mark = ${pattern};\n` });
      assert.ok(!result.ok);
      assert.match(result.output, /(page|worker)\.js: \/\(\?<[=!]a\)b/);
    }
  }
  // The server reads it, a pattern in a string is read only when it is used, and these two are no look-behind.
  const result = validate({ ...sheet, "public/assets/page.js": 'export const later = "(?<=a)b"; export const own = [/[(?<=]/, /\\(?<=/];\n' });
  assert.ok(result.ok, result.output);
});

test("fails without the share cards' shapes, or with only some of them", () => {
  const sheet = { "server/_ssr/router.mjs": literal(SHEET), "public/assets/index-a.css": SHEET };
  for (const contents of ["", SHAPES.slice(0, 500), JSON.stringify({ localities: codes(3187) }), JSON.stringify({ localities: codes(12), counties: codes(42) })]) {
    const result = validate({ ...sheet, "public/assets/share/places.json": contents });
    assert.ok(!result.ok);
    assert.match(result.output, /places\.json: the share cards' shapes .* missing or incomplete/);
  }
});

test("fails without an inlined sheet in the server bundle", () => {
  const result = validate({ "public/assets/index-a.css": SHEET });
  assert.ok(!result.ok);
  assert.match(result.output, /holds no inlined Tailwind stylesheet/);
});

test("does not count a copy in public JavaScript as the server's", () => {
  const result = validate({ "public/worker.js": literal(SHEET), "public/assets/index-a.css": SHEET });
  assert.ok(!result.ok);
  assert.match(result.output, /holds no inlined Tailwind stylesheet/);
});

test("fails when the inlined sheet and the emitted file have drifted apart", () => {
  const result = validate({ "server/_ssr/router.mjs": literal(SHEET), "public/assets/index-a.css": SHEET.replace("red", "blue") });
  assert.ok(!result.ok);
  assert.match(result.output, /drifted apart/);
});

test("fails on a relative url(), which resolves against the page once inlined", () => {
  const relative = SHEET.replace("/assets/x.woff2", "./x.woff2");
  const result = validate({ "server/_ssr/router.mjs": literal(relative), "public/assets/index-a.css": relative });
  assert.ok(!result.ok);
  assert.match(result.output, /relative addresses.*\.\/x\.woff2/);
});

test("fails when browser JavaScript carries the sheet", () => {
  const result = validate({
    "server/_ssr/router.mjs": literal(SHEET),
    "public/assets/index-a.css": SHEET,
    "public/assets/leak.js": literal(SHEET),
  });
  assert.ok(!result.ok);
  assert.match(result.output, /leak\.js: browser JavaScript carries the inlined stylesheet/);
});

test("checks every inlined sheet for leaks, not only the first", () => {
  const result = validate({
    "server/_ssr/router.mjs": literal(SHEET) + `export const other = ${JSON.stringify(OTHER)};\n`,
    "public/assets/index-a.css": SHEET,
    "public/assets/index-b.css": OTHER,
    "public/worker.js": literal(OTHER),
  });
  assert.ok(!result.ok);
  assert.match(result.output, /worker\.js: browser JavaScript carries the inlined stylesheet/);
});

test("fails when the table of server functions has an entry", () => {
  const entry = `\n\t"a1": { functionName: "save_createServerFn_handler", importer: () => import("./save.mjs") }\n`;
  const result = validate({ "server/_ssr/router.mjs": literal(SHEET), "public/assets/index-a.css": SHEET, "server/_ssr/ssr.mjs": table(entry) });
  assert.ok(!result.ok);
  assert.match(result.output, /table of server functions is not empty/);
});

test("fails when it finds no table of server functions", () => {
  const result = validate({ "server/_ssr/router.mjs": literal(SHEET), "public/assets/index-a.css": SHEET, "server/_ssr/ssr.mjs": "export default 1;\n" });
  assert.ok(!result.ok);
  assert.match(result.output, /holds no table of server functions/);
});

// The preload lists beside dynamic imports, as Vite writes them, and the script chain in the server bundle.
const lists = (...files) => `const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=[${files.map((file) => JSON.stringify(file)).join(",")}])))=>i.map(i=>d[i]);\n`;
const chain = (...files) => `var script_chain_default = { "entryGraph": [${files.map((file) => JSON.stringify(file)).join(", ")}], "catalogues": {} };\n`;
const sheets = { "server/_ssr/styles.mjs": literal(SHEET), "public/assets/index-a.css": SHEET };

test("passes when the preload lists name only files the entry has not loaded", () => {
  const result = validate({ ...sheets, "server/_ssr/router.mjs": chain("/assets/react.js"), "public/assets/entry.js": lists("assets/page.js", "assets/page.css") });
  assert.ok(result.ok, result.output);
});

test("fails when a preload list names a file the entry has already loaded", () => {
  const result = validate({ ...sheets, "server/_ssr/router.mjs": chain("/assets/react.js"), "public/assets/page.js": lists("assets/other.js", "assets/react.js") });
  assert.ok(!result.ok);
  assert.match(result.output, /page\.js: .*already loaded.*assets\/react\.js/);
});

test("fails when it finds no script chain, or no preload list, to compare", () => {
  for (const files of [{ "public/assets/entry.js": lists("assets/page.js") }, { "server/_ssr/router.mjs": chain("/assets/react.js"), "public/assets/entry.js": "export const a = 1;\n" }, { "server/_ssr/router.mjs": chain("/assets/react.js"), "public/assets/entry.js": lists() }]) {
    const result = validate({ ...sheets, "server/_ssr/chain.mjs": "", ...files });
    assert.ok(!result.ok);
    assert.match(result.output, /no (?:script chain|preload lists)/);
  }
});
