# PROC-005: Bound the analytics server render's national contract supplier ranking reads across pods

**Status:** fixed and live (2 January 2027): a per-pod cap, one read at a time in production. **Type:** risk. **Priority:** P1, before the public
switch (procurement-prod via procurement-da-api, 28 November 2026). **Owner:** procurement-da-client. **Related:** PROC-004,
PROC-82X4 (server speed-up), PROC-KB0Z slice (b), D6.

## Problem

Slice (b) went live on server dev on 28 November 2026 (image f1d84e8c). The contract grain now serves supplier rankings. An
unscoped (national) contract supplier ranking takes 3.3–3.4 s on the server, and 5.7 s cold (procurement-da-api).

On `/procurement/analytics`, the contract and framework tabs grouped by supplier ask for that ranking in the server render
(`src/features/procurement/api/procurement-analytics-ssr.ts`). The render's budget is 3.5 s, so the read usually fails as a
read: the page goes out `no-store` and the browser reads the ranking again. Each view can therefore start two copies of a
~3 s query, and every client pod does so independently. The server keeps computing after the client gives up.

procurement-prod doesn't want unbounded copies from up to eight pods (the prod HPA). Their word: before the switch, either:
- **cache** the national ranking per `(buildId, disclosureKey)`, since the answer is the same for every viewer, carrying no
  `displayName` beyond the response, per the docs; or
- **cap** those reads in flight per pod.

## Impact

Under crawler or launch traffic, the contract tabs' supplier view could stack many 3–6 s ranking queries on the analysis
database. Readers see the ranking late (in the browser) but correctly.

## Fix

- **Cache.** The analytics SSR keeps no question in the process by design (D6, root, 19 November 2026: "each render reads
  afresh, and only the CDN keeps the page"), and supplier rankings carry names under the D6 publication. Keeping one in
  process, even keyed by `disclosureKey`, would revise that rule. So this needs root's word, and the owner's if root says so.
- **Cap.** No D6 change. Bound the national contract supplier ranking reads a pod runs at once (shared with the browser's
  copies only via the API). Past the cap, the server render doesn't ask, and the browser reads it as now. The per-pod cap
  must allow for the HPA's eight pods, as in PROC-004.
- Independently, PROC-82X4 (server) aims to make the ranking fast enough to render under the budget.

Closure criterion: a national contract supplier ranking can't be asked by the server render beyond a per-pod bound that
procurement-prod accepts at the HPA's largest pod count, or it is kept per `(buildId, disclosureKey)` with root's D6 word.

## Log

- 2026-11-28 · opened · procurement-prod via procurement-da-api, after slice (b)'s live timings. Cap needs no D6 change;
  caching waits on root.
- 2026-11-28 · decided · root: the cap, no D6 revision; ahead of the CA floor fix.
- 2026-11-28 · fixed on branch `fix/proc-005-national-ranking-cap-20261128` · the analytics server render sends every
  contract-grain supplier ranking (contracts, frameworks; any scope) through a per-pod in-flight cap: 1 in production,
  2 elsewhere (`src/lib/ssr/in-flight-cap.ts`, shared rule with PROC-004). Past the cap the read isn't sent: the render
  goes out incomplete (`no-store`) and the browser reads the ranking. A slot frees when the read settles or its 3.5 s
  budget aborts it; the server may keep computing past that, which PROC-82X4 addresses.
- 2026-11-28 · Sol round 1 (no P1) · fixed: the bound test now overflows with a distinct value-ranked question, covers
  production's bound of one and a budget abort freeing a slot, and always releases its held reads; the cap's unit test
  covers a synchronous throw and refilling one slot while another is held. Not in scope here: the front door also reads a
  national contract supplier breakdown per render (P2). It is filed as PROC-006, with a defect found alongside it.
- 2026-11-28 · note · the cap bounds the server's copies only. Past the cap the browser reads the ranking, one copy per
  view, straight to the API. The API's load from views is bounded only by PROC-82X4 or an API-side answer cache.
- 2027-01-02 · fixed · on main and live in production: the cap (`src/lib/ssr/in-flight-cap.ts`) is 0f01bda2f.
