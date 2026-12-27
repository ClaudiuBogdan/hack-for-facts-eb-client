// The share-picture contract of the built server's checks, against small servers that keep or break it.
//   node --test scripts/built-share-image.test.mjs
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";

import { apiAnswers, checkBuiltShareImage } from "./lib/built-share-image.mjs";

async function serving(t, handler) {
  const server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${server.address().port}`;
}

const CARD = Buffer.from("a section's card");
const DRAWN = [200, { "content-type": "image/png", "cache-control": "public, max-age=600" }, "figures"];
const REFUSED = [503, { "content-type": "image/png", "cache-control": "no-store", "retry-after": "10" }, CARD];
const changed = ([status, headers, body], over) => [over.status ?? status, { ...headers, ...over.headers }, over.body ?? body];

/** Checks a server that gives these answers in turn (the last one stays). */
async function check(t, apiUp, ...answers) {
  return checkCard(t, apiUp, undefined, ...answers);
}

async function checkCard(t, apiUp, expectedCard, ...answers) {
  let asked = 0;
  const base = await serving(t, (_, response) => {
    const [status, headers, body] = answers[Math.min(asked, answers.length - 1)];
    asked += 1;
    response.writeHead(status, headers).end(body);
  });
  return checkBuiltShareImage({ base, path: "/x/share-image.png", cookie: "ui-theme=dark", apiUp, expectedCard, cards: [Buffer.from("another card"), CARD], tries: 3, waitMs: 5 });
}

test("the API answers: the picture is owed", async (t) => {
  assert.equal((await check(t, true, DRAWN)).ok, true);
  for (const [answers, reason] of [
    [[REFUSED], /the API answers/u],
    [[DRAWN, changed(DRAWN, { body: "other figures" })], /other bytes/u],
    [[changed(DRAWN, { headers: { "set-cookie": "a=1" } })], /a cookie/u],
    [[changed(DRAWN, { headers: { vary: "Cookie" } })], /a cookie/u],
    [[changed(DRAWN, { headers: { "content-type": "text/html" } })], /image\/png/u],
  ]) {
    const { ok, said } = await check(t, true, ...answers);
    assert.equal(ok, false);
    assert.match(said, reason);
  }
});

test("the API answers, the picture only after a while (PNRR loads after a start): asked again, then right", async (t) => {
  assert.equal((await check(t, true, REFUSED, REFUSED, DRAWN)).ok, true);
});

test("the API does not answer: a 503 with the section's card is owed, for no cache", async (t) => {
  assert.equal((await check(t, false, REFUSED)).ok, true);
  for (const [answer, reason] of [
    [DRAWN, /does not answer/u],
    [changed(REFUSED, { status: 500 }), /does not answer/u],
    [changed(REFUSED, { body: "an unknown picture" }), /section's card/u],
    [changed(REFUSED, { headers: { "retry-after": "" } }), /Retry-After/u],
    [changed(REFUSED, { headers: { "cache-control": "public, max-age=600" } }), /a cache may keep/u],
    [changed(REFUSED, { headers: { "cloudflare-cdn-cache-control": "max-age=600" } }), /a cache may keep/u],
    [changed(REFUSED, { headers: { "set-cookie": "a=1" } }), /a cookie/u],
  ]) {
    const { ok, said } = await check(t, false, answer);
    assert.equal(ok, false);
    assert.match(said, reason);
  }
});

test("an API answers when GraphQL does, not when a gateway refuses, fails or is not there", async (t) => {
  const api = (status, type, body) => serving(t, (_, response) => response.writeHead(status, { "content-type": type }).end(body));
  assert.equal(await apiAnswers(await api(200, "application/json", '{"data":{"__typename":"Query"}}')), true);
  assert.equal(await apiAnswers(await api(403, "text/html", "<title>Attention Required</title>")), false);
  assert.equal(await apiAnswers(await api(200, "text/html", "<p>maintenance</p>")), false);
  assert.equal(await apiAnswers(await api(200, "application/json", '{"errors":[{"message":"down"}]}')), false);
  assert.equal(await apiAnswers("http://127.0.0.1:9"), false);
});

test("an intentional fallback always returns the exact uncached section card, with or without the API", async (t) => {
  const generic = [200, { "content-type": "image/png", "cache-control": "no-store" }, CARD];
  for (const apiUp of [true, false]) {
    const probe = (...answers) => checkCard(t, apiUp, CARD, ...answers);
    assert.equal((await probe(generic)).ok, true);
    for (const wrong of [
      REFUSED, DRAWN, changed(generic, { body: "another card" }),
      changed(generic, { headers: { "cache-control": "public" } }),
      changed(generic, { headers: { "cdn-cache-control": "max-age=600" } }),
      changed(generic, { headers: { "set-cookie": "a=1" } }),
    ]) assert.equal((await probe(generic, wrong)).ok, false);
  }
});
