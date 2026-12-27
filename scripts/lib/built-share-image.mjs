// What the built server owes for a share picture whose figures come from the API (share-images/service.ts):
// - the API answers: 200, the picture;
// - it does not (GitHub's machines are refused by its gateway): 503 with the section's ready-made card, for no cache.
// In both cases the same bytes with a cookie or without, and no cookie set: the picture hangs on the address alone.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

/** Whether the API the built server reads answers a GraphQL request from this machine. */
export async function apiAnswers(url = process.env.INTERNAL_API_URL ?? process.env.VITE_API_URL ?? "https://dev-api.transparenta.eu") {
  try {
    const response = await fetch(new URL("/api/v1/graphql", url), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"query":"{ __typename }"}',
      signal: AbortSignal.timeout(20_000),
    });
    return response.status === 200 && (await response.json()).data?.__typename === "Query";
  } catch {
    return false;
  }
}

/** The ready-made section cards of a build. */
export function sectionCards(outputDir) {
  const folder = join(outputDir, "public", "assets", "images", "share");
  return readdirSync(folder).filter((name) => name.endsWith(".png")).map((name) => readFileSync(join(folder, name)));
}

/**
 * One picture, asked without a cookie and with one. While the API answers, a 503 is asked again (`tries`, `waitMs`: the
 * PNRR release loads for some seconds after a start, one slow read is refused) and is a failure if it stays.
 * An expectedCard is intentional, so it must be served immediately with status 200 even during an outage.
 */
export async function checkBuiltShareImage({ base, path, cookie, apiUp, cards, expectedCard, tries = 6, waitMs = 5_000 }) {
  const staticView = expectedCard !== undefined;
  const outage = !apiUp && !staticView;
  const read = async (cookieHeader) => {
    for (let attempt = 1; ; attempt += 1) {
      const response = await fetch(`${base}${path}`, { headers: { accept: "image/png,text/html", ...(cookieHeader ? { cookie: cookieHeader } : {}) }, signal: AbortSignal.timeout(90_000) });
      const bytes = Buffer.from(await response.arrayBuffer());
      if (staticView || !apiUp || response.status !== 503 || attempt >= tries) return { status: response.status, headers: response.headers, bytes };
      await sleep(waitMs);
    }
  };
  const plain = await read(null);
  const withCookie = await read(cookie);
  const both = [plain, withCookie];
  const header = ({ headers }, name) => headers.get(name) ?? "";
  const drawn = both.every((picture) => header(picture, "cache-control").startsWith("public"));
  const wrong = [
    !both.every((picture) => picture.status === (outage ? 503 : 200)) && `expected HTTP ${outage ? "503: the API does not answer" : staticView ? "200: intentional fallback" : "200: the API answers"}`,
    staticView && !both.every((picture) => picture.bytes.equals(expectedCard)) && "wrong fallback picture",
    !both.every((picture) => header(picture, "content-type") === "image/png") && "expected image/png",
    both.some((picture) => /cookie/iu.test(header(picture, "vary")) || picture.headers.has("set-cookie")) && "a cookie in Vary or Set-Cookie",
    // Two pictures with figures, or two section cards. A read too slow for one request draws a card without figures (no-store): it says nothing.
    (drawn || !apiUp) && !plain.bytes.equals(withCookie.bytes) && "other bytes with a cookie",
    outage && !both.every((picture) => /^\d+$/u.test(header(picture, "retry-after"))) && "no Retry-After",
    (staticView || outage) && !both.every((picture) => header(picture, "cache-control") === "no-store" && !picture.headers.has("cloudflare-cdn-cache-control") && !picture.headers.has("cdn-cache-control")) && "a fallback a cache may keep",
    outage && !cards.some((card) => card.equals(plain.bytes)) && "not a section's card",
  ].filter(Boolean);
  const said = `${path}: HTTP ${plain.status}/${withCookie.status}, ${plain.bytes.length}/${withCookie.bytes.length} bytes, Cache-Control "${header(plain, "cache-control")}"/"${header(withCookie, "cache-control")}"`;
  return { ok: wrong.length === 0, said: wrong.length === 0 ? said : `${said}: ${wrong.join("; ")}` };
}
