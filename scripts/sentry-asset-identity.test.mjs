import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runtimeDebugId } from "./sentry-asset-identity.mjs";

const id = "702f10da-79f1-42d5-8dae-80af31c830c0";
const otherId = "ff9ab387-5a07-5507-898f-48cdea47a0d5";
const marker = (value) => `self._sentryDebugIdIdentifier = "sentry-dbid-${value}";`;

test("debug comments cannot override the browser's ID", () => {
  assert.throws(() => runtimeDebugId(`//# debugId=${id}`, "entry.js"), /runtime Sentry Debug ID/);
  assert.throws(() => runtimeDebugId(`${marker(id)}\n//# debugId=${otherId}`, "entry.js"), /Runtime\/comment/);
});

test("copies maps privately and rejects the historically green upload-only mismatch", (t) => {
  const root = mkdtempSync(join(tmpdir(), "sentry-identities-"));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const served = join(root, "served");
  const upload = join(root, "upload");
  const run = (script) => spawnSync(process.execPath, [
    fileURLToPath(new URL(script, import.meta.url)),
    ...(script.startsWith("./prepare") ? [served, upload] : [upload, served]),
  ], { encoding: "utf8" });
  mkdirSync(served);
  writeFileSync(join(served, "entry.js"), `${marker(id)}\n//# sourceMappingURL=entry.js.map\n`);
  writeFileSync(join(served, "entry.js.map"), JSON.stringify({
    version: 3, sources: ["entry.ts"], sourcesContent: ["console.log(1);"], names: [], mappings: "AAAA",
  }));
  const setup = run("./prepare-sentry-artifacts.mjs");
  assert.equal(setup.status, 0, setup.stderr);
  assert.match(run("./validate-sentry-debug-ids.mjs").stderr, /public asset tree/);
  rmSync(join(served, "entry.js.map"));
  assert.equal(JSON.parse(readFileSync(join(upload, "entry.js.map"))).debug_id, id);
  const good = run("./validate-sentry-debug-ids.mjs");
  assert.equal(good.status, 0, good.stderr);

  writeFileSync(join(upload, "entry.js"), `${marker(otherId)}\n//# sourceMappingURL=entry.js.map\n`);
  const mapPath = join(upload, "entry.js.map");
  const map = JSON.parse(readFileSync(mapPath));
  writeFileSync(mapPath, JSON.stringify({ ...map, debug_id: otherId, debugId: otherId }));
  const bad = run("./validate-sentry-debug-ids.mjs");
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /Served and upload JavaScript differ/);
});
