#!/usr/bin/env node
// HTML stays private to browsers and general shared caches. With the opt-in enabled, Cloudflare alone
// may store successful canonical documents. Exercise each mode in the built server.
//   node scripts/check-built-page-cache-headers.mjs [.output]

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { createServer } from "node:net";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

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
  `/primarie/${SAMPLE.cui}/share-image.png`,
];

/** Every page route the router knows, from the generated tree, with sample parameters; plus a path that is no page. */
function pagePaths() {
  const tree = readFileSync("src/routeTree.gen.ts", "utf8");
  const full = new Set([...tree.matchAll(/fullPath: '([^']+)'/gu)].map((match) => match[1]));
  const paths = [...full]
    .filter((path) => !NOT_PAGES.test(path))
    .map((path) => path.replace(/\/\$$/u, "/x").replace(/\$(\w+)/gu, (_, key) => SAMPLE[key] ?? "1").replace(/(.)\/$/u, "$1"));
  return [...new Set(paths), "/__no-such-page__"];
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
  let next = 0;
  const worker = async () => {
    while (next < paths.length) {
      const path = paths[next++];
      try {
        const response = await fetch(`${base}${path}`, { redirect: "manual", signal: AbortSignal.timeout(90_000) });
        await response.arrayBuffer();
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
        if (path === "/__no-such-page__" && response.status !== 404) failures.push(`${label} ${path}: HTTP ${response.status}, expected 404`);
      } catch (error) {
        failures.push(`${label} ${path}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  const summary = [...statuses].sort(([a], [b]) => a - b).map(([status, count]) => `${count}×${status}`).join(", ");
  console.log(`${label}: ${paths.length} paths (${summary}), HTML cache policy: ${failures.length === before ? "ok" : "see below"}`);
  return statuses;
}

/** The same picture with a cookie or without, still public, never varying on or setting a cookie. */
async function checkShareImage(base, path, failures) {
  const read = async (cookie) => {
    const response = await fetch(`${base}${path}`, { headers: { accept: "image/png", ...(cookie ? { cookie } : {}) }, signal: AbortSignal.timeout(90_000) });
    return { status: response.status, cache: response.headers.get("cache-control") ?? "", vary: response.headers.get("vary") ?? "", setCookie: response.headers.get("set-cookie"), bytes: Buffer.from(await response.arrayBuffer()) };
  };
  const plain = await read(null);
  const withCookie = await read("user-locale=en; ui-theme=dark; currency=EUR");
  // Bytes are compared between two full cards only: an API slow for one request draws a card without figures (no-store).
  const full = plain.cache.startsWith("public") && withCookie.cache.startsWith("public");
  const same = plain.status === withCookie.status && (!full || plain.bytes.equals(withCookie.bytes));
  const clean = !/cookie/iu.test(plain.vary + withCookie.vary) && !plain.setCookie && !withCookie.setCookie;
  if (plain.status === 200 && same && clean) console.log(`ok  ${path}: ${full ? `public, the same ${plain.bytes.length} bytes` : "a card without figures"} with a cookie or without`);
  else failures.push(`${path}: HTTP ${plain.status}/${withCookie.status}, same ${same}, vary "${plain.vary}"/"${withCookie.vary}", set-cookie ${Boolean(plain.setCookie || withCookie.setCookie)}`);
}

const paths = pagePaths();
const failures = [];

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

const reading = await startServer({ CLOUDFLARE_PUBLIC_HTML: "true" });
try {
  await walk(reading.base, paths, "API read", failures);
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
  for (const path of SHARE_IMAGES) await checkShareImage(reading.base, path, failures);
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
  const statuses = await walk(failing.base, paths, "API down", failures);
  if (![...statuses.keys()].some((status) => status >= 500)) failures.push("API down: no 5xx answered, so the failed-read case was not exercised");
} finally {
  failing.server.kill();
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  console.error("A document failed its cache or representation contract.");
  process.exit(1);
}
