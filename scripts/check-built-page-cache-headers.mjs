#!/usr/bin/env node
// HTML stays private to browsers and general shared caches. With the opt-in enabled, Cloudflare alone
// may store successful canonical documents. Exercise each mode in the built server.
// A record page the server could not name (the API down) is a 503, never a 200 named by its address, and one read
// failing never takes down, renames or closes a page it can do without (GSC-001, lib/record-heads.mjs). Only where the API
// answers this machine: its gateway refuses GitHub's, and there the script says that no record was checked.
//   node scripts/check-built-page-cache-headers.mjs [.output]

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer as createHttpServer, request as httpRequest } from "node:http";
import { createServer } from "node:net";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { apiAnswers, checkBuiltShareImage, sectionCards } from "./lib/built-share-image.mjs";
import { apiDownFault, askAgainIfLate, headOf, oneReadFault, readFault } from "./lib/record-heads.mjs";

const outputDir = process.argv[2] ?? ".output";
const policy = JSON.parse(readFileSync(new URL("../config/cloudflare-public-html.json", import.meta.url), "utf8"));
const PUBLIC_SHELLS = new Set(["/", "/primarie", "/provocare"]);

/** A value for each path parameter: the header must not depend on it, only the page's outcome (200, 404, 500) does. */
const SAMPLE = {
  lang: "ro", cui: "4305857", siruta: "54975", countyCode: "CJ", countySiruta: "12", chamber: "cdep", cod: "POP107D",
  electionKey: "2024-prezidentiale",
};
/** Not HTML: images, data and the sitemaps, with headers of their own (a sitemap renders from no cookie). */
const NOT_PAGES = /^\/(admin|api|development)(\/|$)|^\/sitemap[-.]|\.(png|json|xml)$/u;
const SHARE_IMAGES = [
  "/national-budget/share-image.png?an=2025&lang=ro",
  "/pnrr/share-image.png",
  `/entities/${SAMPLE.cui}/share-image.png`,
  `/primarie/${SAMPLE.cui}/share-image.png?year=2025&report_type=DETAILED&main_creditor_cui=${SAMPLE.cui}`,
];
// These views cannot be drawn exactly. Their fallback is independent of API availability.
const GENERIC_INSTITUTION_IMAGES = [
  `/primarie/${SAMPLE.cui}/share-image.png`,
  `/entities/${SAMPLE.cui}/share-image.png?year=2025&transferFilter=no-transfers`,
];

/** Records the API has, one or more per record route whose head comes from a read: a made-up key would only say 404. */
const RECORDS = [
  "/alegeri/ro%3Aeuropean%3A2007", "/alegeri/contest/ro%3Alocal%3A2024%3A2024-06-09%3Amayor%3Auat%3A54975", "/alegeri/loc/54975",
  "/companies/1590082", "/entities/4305857", "/ins/seturi/POP107D", "/ins/teritorii/54975", "/justice/courts/TribunalulCLUJ",
  "/legislation/acts/72159", "/ngos/30339344", "/ngos/registry/3460-A-2026", "/primarie/4305857", "/public-enterprises/13267213",
  "/public-enterprises/authorities/43507695", "/procurement/institutions/4305857", "/procurement/suppliers/1590082",
  // A firm with contract awards and no direct purchase: a question of its own decides its robots line.
  "/procurement/suppliers/34378400",
  "/procurement/contract-awards/elicitatie_api_pub%3Aca%3A100548706%3A106357678",
  "/procurement/direct-acquisitions/0826e7b2fec92137738531e984cc76e1aa9b55568defce3b6eb2215e2452e8b7",
  "/parlament/proiecte/23604", "/parlament/membri/2%3A2024%3A302", "/parlament/voturi/camera/cdep%3A37554",
  "/procurement/analytics?cpv=336",
  // Of each list a code only the API holds, and one the site's own list does: that page needs no API. The first of the two
  // is the one whose read is seen, and failed: the server keeps the list for the second.
  "/classifications/functional/65.06.01", "/classifications/functional/65", "/classifications/economic/20", "/classifications/economic/20.04.01",
];
/** The sections' own pages with server reads, asked beside the records with one read failing at a time. */
const HUBS = ["/", "/alegeri", "/companies", "/ins", "/justice", "/ngos", "/parlament", "/procurement", "/public-enterprises", "/public-institutions"];

/** Every page route the router knows, from the generated tree, with sample parameters; the records; a path that is no page. */
function pagePaths() {
  const tree = readFileSync("src/routeTree.gen.ts", "utf8");
  const full = [...new Set([...tree.matchAll(/fullPath: '([^']+)'/gu)].map((match) => match[1]))].filter((path) => !NOT_PAGES.test(path));
  const sampled = (path) => path.replace(/\/\$$/u, "/x").replace(/\$(\w+)/gu, (_, key) => SAMPLE[key] ?? "1").replace(/(.)\/$/u, "$1");
  return {
    paths: [...new Set([...full.map(sampled), ...RECORDS]), "/__no-such-page__"],
    records: [...new Set([...full.filter((path) => path.includes("$")).map(sampled), ...RECORDS])],
  };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

async function startServer(env) {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, [join(outputDir, "server", "index.mjs")], {
    env: { ...process.env, ...env, PORT: String(port), HOST: "127.0.0.1" },
    stdio: ["ignore", "ignore", "ignore"],
  });
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`The server exited with ${server.exitCode} before answering.`);
    try {
      await fetch(`${base}/robots.txt`, { signal: AbortSignal.timeout(2_000) });
      return { base, server };
    } catch {
      await sleep(500);
    }
  }
  server.kill();
  throw new Error("The server did not answer within a minute.");
}

/** A header that lets a shared cache keep the response. */
const shared = (cacheControl, cdnCacheControl) =>
  /\bpublic\b|s-maxage/iu.test(cacheControl) || /\b(s-)?max-age=[1-9]/iu.test(cdnCacheControl);

async function walk(base, paths, label, failures) {
  const before = failures.length;
  const statuses = new Map();
  const pages = new Map();
  let next = 0;
  const worker = async () => {
    while (next < paths.length) {
      const path = paths[next++];
      try {
        const response = await fetch(`${base}${path}`, { redirect: "manual", signal: AbortSignal.timeout(90_000) });
        pages.set(path, { status: response.status, ...headOf(await response.text()) });
        const cacheControl = response.headers.get("cache-control") ?? "";
        const cdnCacheControl = response.headers.get("cdn-cache-control") ?? "";
        const cloudflare = response.headers.get("cloudflare-cdn-cache-control") ?? "";
        const canKeep = shared("", cloudflare);
        const permitted = policy.paths.includes(path) && response.status === 200 && (label !== "API down" || PUBLIC_SHELLS.has(path));
        if (canKeep && (!permitted || response.headers.has("set-cookie"))) failures.push(`${label} ${path}: unexpected Cloudflare policy "${cloudflare}"`);
        if (PUBLIC_SHELLS.has(path) && !canKeep) failures.push(`${label} ${path}: canonical HTML was not eligible (HTTP ${response.status})`);
        if (response.headers.has("x-transparenta-html-cache-candidate")) failures.push(`${path}: internal cache nomination reached client`);
        statuses.set(response.status, (statuses.get(response.status) ?? 0) + 1);
        if (shared(cacheControl, cdnCacheControl)) failures.push(`${label} ${path}: HTTP ${response.status}, Cache-Control "${cacheControl}", CDN-Cache-Control "${cdnCacheControl}"`);
        if (response.status === 503 && !response.headers.has("retry-after")) failures.push(`${label} ${path}: HTTP 503 without Retry-After`);
        if (path === "/__no-such-page__" && response.status !== 404) failures.push(`${label} ${path}: HTTP ${response.status}, expected 404`);
      } catch (error) {
        failures.push(`${label} ${path}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  const summary = [...statuses].sort(([a], [b]) => a - b).map(([status, count]) => `${count}×${status}`).join(", ");
  console.log(`${label}: ${paths.length} paths (${summary}), HTML cache policy: ${failures.length === before ? "ok" : "see below"}`);
  return { statuses, pages };
}

/** The API in front of the server under test: every answer is asked of the real one once, and one operation can fail. */
const answers = new Map();
async function startApi(failing) {
  const upstream = process.env.INTERNAL_API_URL ?? process.env.VITE_API_URL ?? "https://dev-api.transparenta.eu";
  const asked = new Set();
  const api = createHttpServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString("utf8");
    const operation = /\b(?:query|mutation)\s+(\w+)/u.exec(body)?.[1] ?? new URL(request.url, "http://api").pathname;
    asked.add(operation);
    if (operation === failing) {
      response.writeHead(500, { "content-type": "application/json" }).end('{"errors":[{"message":"down for the check"}]}');
      return;
    }
    const key = `${request.method} ${request.url} ${body}`;
    if (!answers.has(key)) {
      answers.set(key, fetch(upstream + request.url, {
        method: request.method,
        headers: { "content-type": request.headers["content-type"] ?? "application/json", accept: "application/json" },
        ...(body ? { body } : {}),
        signal: AbortSignal.timeout(60_000),
      }).then(async (answer) => ({ status: answer.status, type: answer.headers.get("content-type") ?? "application/json", body: Buffer.from(await answer.arrayBuffer()) })));
    }
    try {
      const answer = await answers.get(key);
      response.writeHead(answer.status, { "content-type": answer.type }).end(answer.body);
    } catch {
      answers.delete(key);
      response.writeHead(502).end();
    }
  });
  const port = await freePort();
  await new Promise((resolve) => api.listen(port, "127.0.0.1", resolve));
  const { base, server } = await startServer({ INTERNAL_API_URL: `http://127.0.0.1:${port}` });
  return {
    asked,
    page: async (path) => {
      const response = await fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(90_000) });
      return { status: response.status, ...headOf(await response.text()) };
    },
    stop: () => {
      server.kill();
      api.close();
      api.closeAllConnections();
    },
  };
}

/** Each read failing alone, on a fresh server (a read kept in memory would hide it). Returns how many pages were looked at. */
async function checkOneReadDown(paths, failures) {
  const whole = new Map();
  const pagesOf = new Map();
  const learning = await startApi();
  try {
    for (const path of paths) {
      learning.asked.clear();
      const page = await askAgainIfLate(await learning.page(path), () => learning.page(path));
      whole.set(path, page);
      const fault = readFault(path, page);
      if (fault) failures.push(fault);
      else for (const operation of learning.asked) pagesOf.set(operation, [...(pagesOf.get(operation) ?? []), path]);
    }
  } finally {
    learning.stop();
  }
  const queue = [...pagesOf];
  const reads = queue.length;
  let looked = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [operation, pages] = next;
      const api = await startApi(operation);
      try {
        for (const path of pages) {
          const fault = oneReadFault(path, operation, await api.page(path), whole.get(path));
          looked += 1;
          if (fault) failures.push(fault);
        }
      } finally {
        api.stop();
      }
    }
  }));
  return { reads, looked };
}

const { paths, records } = pagePaths();
const failures = [];
const apiUp = await apiAnswers();
/** The record pages really compared: with the API down, and with one read failing. A green run says how much it saw. */
let checked = 0;
let looked = 0;
const recordsRead = () => RECORDS.filter((path) => !readFault(path, read.get(path))).length;

const disabled = await startServer({ CLOUDFLARE_PUBLIC_HTML: "" });
try {
  const page = await fetch(disabled.base, { headers: { cookie: "__session=test-only" }, signal: AbortSignal.timeout(30_000) });
  await page.arrayBuffer();
  if (page.status !== 200 || page.headers.has("cloudflare-cdn-cache-control") || page.headers.has("x-transparenta-html-cache-candidate")) {
    failures.push("Default origin served a CDN cache policy or internal marker on the homepage");
  }
} finally {
  disabled.server.kill();
}

let read;
const reading = await startServer({ CLOUDFLARE_PUBLIC_HTML: "true" });
try {
  read = (await walk(reading.base, paths, "API read", failures)).pages;
  for (const [path, headers, expected] of [
    ["/", { cookie: "__session=test-only; __client_uat=123" }, true],
    ["/", { cookie: "__session=test-only; user-currency=RON; user-inflation-adjusted=false" }, false],
    ["/", { cookie: "__session=test-only; ui-theme=dark; user-locale=en" }, false],
    ["/?lang=en", { cookie: "ui-theme=dark" }, false],
    ["/", { cookie: "page-notices-dismissed=foo" }, false],
    ["/", { authorization: "Bearer test-only" }, false],
    ["/", { accept: "text/markdown" }, false],
    ["/?q=test", {}, false],
  ]) {
    const response = await fetch(reading.base + path, { headers, signal: AbortSignal.timeout(30_000) });
    const body = await response.text();
    const cache = response.headers.get("cloudflare-cdn-cache-control") ?? "";
    if (response.status !== 200 || shared("", cache) !== expected) failures.push(`${path} ${JSON.stringify(headers)}: HTTP ${response.status}, CF policy "${cache}"`);
    // The theme follows its cookie; the language the address alone (owner, 3 Dec 2026), never a `user-locale` cookie.
    const lang = new URL(path, reading.base).searchParams.get("lang") === "en" ? "en" : "ro";
    if (headers.cookie?.includes("ui-theme=dark") && !new RegExp(`<html[^>]+lang="${lang}"[^>]+class="dark"`, "u").test(body)) failures.push(`${path}: personalized request lost its theme, or took its language from a cookie (expected lang="${lang}")`);
    if (body.includes("test-only") || body.includes("window.__APP_AUTH__=")) failures.push(`${path}: a request credential or SSR auth identity entered the document`);
  }
  if (apiUp) {
    const late = RECORDS.filter((path) => read.get(path)?.status === 503);
    for (const path of late) {
      read.set(path, await askAgainIfLate(read.get(path), async () => {
        const response = await fetch(reading.base + path, { redirect: "manual", signal: AbortSignal.timeout(90_000) });
        return { status: response.status, ...headOf(await response.text()) };
      }));
    }
    if (late.length > 0) console.log(`Late in the walk, asked again: ${late.map((path) => `${path} ${read.get(path).status}`).join(", ")}`);
    failures.push(...RECORDS.map((path) => readFault(path, read.get(path))).filter(Boolean));
  }
  const cards = sectionCards(outputDir);
  const institutions = readFileSync(join(outputDir, "public", "assets", "images", "share", "institutions-ro.png"));
  for (const path of [...SHARE_IMAGES, ...GENERIC_INSTITUTION_IMAGES]) {
    const expectedCard = GENERIC_INSTITUTION_IMAGES.includes(path) ? institutions : undefined;
    const { ok, said } = await checkBuiltShareImage({ base: reading.base, path, cookie: "user-locale=en; ui-theme=dark; currency=EUR", apiUp, cards, expectedCard });
    if (ok) console.log(`ok  ${said}`);
    else failures.push(said);
  }
} finally {
  reading.server.kill();
}

// Use the actual host over loopback so the production-only origin selector sees the intended URL.
function readWithHost(base, path, host, headers) {
  return new Promise((resolve, reject) => {
    const request = httpRequest(base + path, {
      headers: { host, accept: "text/html", ...headers },
      signal: AbortSignal.timeout(30_000),
    }, response => {
      response.on("error", reject);
      response.on("end", () => resolve(response));
      response.resume();
    });
    request.on("error", reject);
    request.end();
  });
}

const homepage = await startServer({ CLOUDFLARE_PUBLIC_HTML: "homepage" });
try {
  const host = policy.productionHomepage.hostname;
  const cases = [
    { label: "anonymous", path: "/", host, eligible: true, varies: false },
    { label: "other host", path: "/", host: "dev-chronos.transparenta.eu", eligible: false, varies: true },
    { label: "other path", path: "/primarie", host, eligible: false, varies: false },
    { label: "language query", path: "/?lang=en", host, eligible: false, varies: true },
    { label: "session cookie", path: "/", host, headers: { cookie: "__session=test-only" }, eligible: false, varies: true },
    { label: "preference cookie", path: "/", host, headers: { cookie: "ui-theme=dark" }, eligible: false, varies: true },
    { label: "Markdown", path: "/", host, headers: { accept: "text/markdown" }, type: "text/markdown", eligible: false, varies: true },
  ];
  const expectedTtl = "public, max-age=300, must-revalidate, stale-if-error=0";
  for (const variant of cases) {
    const { headers, statusCode } = await readWithHost(homepage.base, variant.path, variant.host, variant.headers);
    const ttl = headers["cloudflare-cdn-cache-control"];
    const varies = String(headers.vary ?? "").toLowerCase().split(/,\s*/u).includes("accept");
    const noStore = headers["cache-control"] === "private, no-store" && headers["cdn-cache-control"] === "no-store";
    const type = String(headers["content-type"] ?? "").split(";")[0];
    const valid = statusCode === 200 && noStore && varies === variant.varies && type === (variant.type ?? "text/html") &&
      ttl === (variant.eligible ? expectedTtl : undefined) && !headers["set-cookie"] && !headers["x-transparenta-html-cache-candidate"];
    if (!valid) failures.push(`Production homepage ${variant.label}: HTTP ${statusCode}, type ${type}, Vary ${headers.vary}, TTL ${ttl}, no-store ${noStore}`);
  }
  console.log(`Production homepage: checked ${cases.length} origin variants`);
} finally {
  homepage.server.kill();
}

// The same pages with every server read failing: the 5xx and degraded renders must not be shareable either.
const failing = await startServer({ CLOUDFLARE_PUBLIC_HTML: "true", INTERNAL_API_URL: "http://127.0.0.1:9" });
try {
  const { statuses, pages } = await walk(failing.base, paths, "API down", failures);
  if (![...statuses.keys()].some((status) => status >= 500)) failures.push("API down: no 5xx answered, so the failed-read case was not exercised");
  if (apiUp) {
    const both = records.filter((path) => pages.has(path) && read.has(path));
    checked = both.length;
    failures.push(...both.map((path) => apiDownFault(path, pages.get(path), read.get(path))).filter(Boolean));
  }
} finally {
  failing.server.kill();
}

if (apiUp) {
  const before = failures.length;
  const one = await checkOneReadDown([...HUBS, ...RECORDS], failures);
  looked = one.looked;
  if (looked === 0) failures.push("No page asked the API: no read was failed");
  console.log(`One read down: ${one.reads} reads, ${looked} pages, ${failures.length - before} faults`);
}
console.log(apiUp
  ? `record heads: ${checked} of ${records.length} checked with the API down (${recordsRead()} of ${RECORDS.length} real records read), ${looked} pages with one read failing`
  : `record heads: NOT CHECKED, 0 of ${records.length}: the API does not answer from this machine`);

if (failures.length > 0) {
  console.error(failures.join("\n"));
  console.error("A document failed its cache or representation contract.");
  process.exit(1);
}
