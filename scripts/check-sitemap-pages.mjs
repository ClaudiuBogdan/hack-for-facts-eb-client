#!/usr/bin/env node
// Every page public/sitemap-sections.xml (the sitemap index's sections) lists must answer as an indexable page on a running site. The rule is in
// docs/seo-agent-readiness.md (Sitemap). For each listed path, fetched as a crawler would and paced one at a time:
//   - 200, with no redirect;
//   - no `noindex` in the page's robots meta. The `X-Robots-Tag` header is not judged: Chronos dev's crawl guard puts
//     `noindex` on every response;
//   - a canonical that is absent or names the path itself;
//   - an <h1> in the server's HTML. An `ssr: false` route that redirects in the browser answers 200 with an empty
//     shell, and has none.
//   node scripts/check-sitemap-pages.mjs https://dev-chronos.transparenta.eu
//   node scripts/check-sitemap-pages.mjs http://127.0.0.1:3000

import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const base = (process.argv[2] ?? "http://127.0.0.1:3000").replace(/\/+$/u, "");
const SITE = "https://transparenta.eu";
const sitemap = readFileSync("public/sitemap-sections.xml", "utf8");
const paths = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/gu)].map(([, loc]) => {
  if (!loc.startsWith(`${SITE}/`)) throw new Error(`not a ${SITE} address: ${loc}`);
  return loc.slice(SITE.length);
});

/** What is wrong with one page's answer, or nothing. */
function problemsOf(path, status, html) {
  if (status !== 200) return [`status ${status}`];
  const problems = [];
  const robots = /<meta[^>]+name="robots"[^>]*>/u.exec(html)?.[0] ?? "";
  if (robots.includes("noindex")) problems.push(`robots ${robots}`);
  const canonical = /<link[^>]+rel="canonical"[^>]*href="([^"]*)"/u.exec(html)?.[1];
  if (canonical !== undefined && new URL(canonical, SITE).pathname !== path) problems.push(`canonical ${canonical}`);
  if (!/<h1[\s>]/u.test(html)) problems.push("no <h1> in the server HTML");
  return problems;
}

let failed = 0;
for (const path of paths) {
  const response = await fetch(base + path, {
    redirect: "manual",
    headers: { "user-agent": "Mozilla/5.0 (compatible; transparenta-sitemap-check)" },
  });
  const problems = problemsOf(path, response.status, response.status === 200 ? await response.text() : "");
  if (problems.length > 0) failed += 1;
  console.log(`${problems.length === 0 ? "ok  " : "FAIL"} ${path}${problems.length === 0 ? "" : `: ${problems.join("; ")}`}`);
  await sleep(500);
}
console.log(`${paths.length - failed}/${paths.length} listed pages answer as indexable pages on ${base}`);
process.exitCode = failed === 0 ? 0 : 1;
