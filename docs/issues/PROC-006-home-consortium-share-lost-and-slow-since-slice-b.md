# PROC-006: Restore the front door's joint-venture share and take its national supplier breakdown off every render

**Status:** fixed (2026-11-29, verified on Chronos dev, b31142dc) and live (2 January 2027): the front door shows the joint
wins' share of the awarded value, now from the supplier ranking's `joint` group (`lib/home-trends.ts`). **Verified:** 2026-11-29. **Type:** defect. **Priority:** P1, before the public
switch. **Owner:** procurement-da-client. **Related:** PROC-005, PROC-82X4 (server speed-up), PROC-KB0Z slice (b), D6.

## Problem

Found in the Sol review of PROC-005 (round 1, P2) and checked live on Chronos dev on 28 November 2026, after slice (b)
went live on server dev (image f1d84e8c).

The front door (`/procurement`) reads a national contract supplier breakdown on every server render, inside its national
query (`awardsSellers: procurementBreakdown(scope: $awards, dimension: supplier, topN: 1, rankBy: value)`,
`src/features/procurement/api/graphql/procurement-home-queries.ts:75`). It reads the same breakdown for each roads CPV
prefix in the categories query (`roads${i}`, same file, line 128). It uses them only for the joint-venture sentence
(`consortium()` in `procurement-home-api.ts:166`, `consortiumLede` in `lib/home-text.ts:95`).

Since slice (b), two things changed.
1. **The sentence is gone.** The API now serves joint awards as a `joint` bucket, with `valueWithheldAssociationSum: null`.
   On 2025's contracts the `joint` bucket is 116.7 bn lei, 63.6 % of value (dev API, 28 November 2026, 23:3xZ).
   `consortium()` still reads `valueWithheldAssociationSum`, gets null and returns no share, so the band's lede
   ("…% din valoarea contractelor atribuite în 2025 a mers la asocieri de firme") no longer renders. It isn't wrong, just
   missing.
2. **The render is slow.** The breakdown now takes the API 3.4–3.5 s nationally. Three server renders of `/procurement`
   through a port-forward took 5.05 s, 3.93 s and 3.57 s; the code's own note expects 0.5–1 s. The national read's
   deadline is 5 s, so a cold call can fail it: the band then reads again in the browser, and the render goes out
   `no-store` (it is `no-store` today in any case).

## Impact

- Readers of the front door, procurement's busiest page, lose the joint-venture share and wait 3.5–5 s for the first byte.
- Every render runs a ~3.4 s national scan on the analysis database, plus one per roads prefix. No memo applies: the
  national query carries direct purchases, which D6 keeps out of the server process.

## Fix (proposal, for root)

1. **Read the share from the `joint` bucket.** The joint share is the `joint` bucket's value, or the old
   `valueWithheldAssociationSum` while an API serves that, over the sum of every bucket's value (top firms, `withheld`,
   `joint`, other). Do the same for the roads prefixes. Test against slice (b)'s shape and the old one.
2. **Take the breakdown out of the per-render national query.** Read the national and roads joint shares in their own
   contract-only query. It carries no direct purchase and no name: two numbers per scope. Then either:
   - (a) **keep those numbers per `(buildId, disclosureKey)` in the process**, one read per pod per publication. This
     keeps no question and no name, but it is a process cache, so it needs root's word on D6; or
   - (b) **cap it** with PROC-005's in-flight cap, and read it in the browser past the cap. Note: past the cap, every
     viewer's browser runs the 3.4 s scan, so on the busiest page (b) bounds the server's copies but not the API's load.
   Recommendation: (a). The other national figures stay per render as now.
3. PROC-82X4 (server) speeds up the breakdown itself.

Closure criterion: the front door shows the joint-venture share from slice (b)'s shape, and its server render no longer
runs the national supplier breakdown per render, or that read is bounded in a way procurement-prod accepts.

**Production deploy order (root, 29 November 2026).** Production's API must serve the `joint_win` totals disclosure
(server dev a57c7a0f) before this client (41d76925 or later) goes out. With the client first, the share reads as no joint
win and the sentence stays hidden; nothing wrong is shown. On a server without `procurementTotals` at all, only the
totals request fails and the national figures stand. The launch checklist carries this line
(scrapper `docs/platform/runbooks/public-launch-checklist.md`, Data gates).

## Log

- 2026-11-28 · opened · Sol review of PROC-005, round 1 (P2: home not under the cap); checked live on Chronos dev
  (render 3.6–5.0 s, share missing) and on the dev API (`joint` bucket 63.6 %, `valueWithheldAssociationSum` null).
- 2026-11-29 · decided · root: all three. Ship item 1 now (one Sol round, the owner's word). procurement-da-api builds a
  `joint_win` disclosure on unscoped `procurementTotals` (root's approval); once it is served, the front door reads the
  national and roads shares from totals and drops `awardsSellers` and the roads breakdowns from its render. That
  replaces item 2's (a) and (b).
- 2026-11-29 · fixed on branch `fix/proc-006-home-joint-share-20261129` (item 1) · `jointShareOf` in
  `procurement-home-api.ts` reads the `joint` group (by key or kind) over every bucket, or the older consortium sum
  beside the buckets; a block holding money with neither, or a joint group of unknown money, says no share rather than
  0%. The roads share needs both prefixes' shares. The render's speed is unchanged until totals replace the breakdowns.
- 2026-11-29 · Sol round 1 (one P1) · fixed: an abstaining breakdown (empty buckets, `meta.answerability: abstained`)
  or a missing roads prefix was read as no money and could misstate the roads share (P1). It now says no share. A
  money-build block (`dateBasis: award_day`) with no joint group is a confirmed zero, not unknown (P2). The tests now
  cover mixed shapes across the roads prefixes, matching national stats, the rendered 64 % and the read carrying no
  firm code or name (P2).
- 2026-11-29 · Sol round 2 (no P1) · fixed, self-read after the review cap: the server's money-build date basis is
  `award_day (contract conclusion, money build)`, so the client now matches its `award_day` prefix as the server does
  (P2), and the tests use the served value.
- 2026-11-29 · live on Chronos dev · item 1 (client 6ac2d2ca): "64% … ; la drumuri, 88%." · procurement-da-api's
  `joint_win` disclosure live on server dev (a57c7a0f, 10:00Z).
- 2026-11-29 · fixed on branch `fix/proc-006-home-totals-20261129` (item 3, root's word) · a `procurementTotals` request
  of its own, beside the national query (so a totals error, or a server without the field, leaves only the share
  unsaid), with three requests: the year nationally and per roads prefix, awarded ordinary and
  call-off contracts. The share is `joint_win` over the awarded total; joint_win's absence is a zero, disclosures are
  never added up, and an answer missing for the nation or for either roads prefix gives no share. `awardsSellers` and the
  `roads0`/`roads1` supplier breakdowns are gone from the render; the roads share moves from the categories read into
  the national one. The analytics tabs' supplier rankings are unchanged (PROC-005's cap).
- 2026-11-29 · Sol round 1 (two P1) · fixed: totals inside the national request would have failed the whole national
  read on a totals error (the transport throws on any field error) or on a server without the field; they now go in a
  request of their own. Noted, not fixable client-side: a server with the totals field but without the `joint_win`
  disclosure reads as no joint win and hides the sentence (fails safe; deploy the server first).
- 2026-11-29 · Sol round 2 (one new P1) · fixed after the review cap, self-read: waiting for the totals after the names
  lookup widened the D6 window, so a supplier withheld meanwhile could reach the server render's payload. The totals now
  land before the last guard, and a newer publication seen during their wait discards the read (StaleDisclosureError);
  a mutation check shows the test fails without the guard. P2: the totals get their own 2.5 s deadline, so a stalled
  totals read never holds the national figures. P3, accepted: if the national read fails first, the totals request runs
  on until its deadline.
- 2026-11-29 · pushed to dev · 41d76925 (root, the owner's word, 10:40Z). Deploy order recorded above and on the launch
  checklist (root's ask).
- 2026-11-29 · fixed, verified · live on Chronos dev (client b31142dc, pin ad198d2bb, 11:33Z), both pods: "64% … ; la
  drumuri, 88%." (national 116.7 of 183.5 bn lei; roads 52.9 of 60.2 bn lei); the front door renders in 0.2–0.5 s against
  3.6–5.0 s before. Closed by root.
- 2027-01-02 · fixed · on main and live in production: the front door shows the share of the awarded value won jointly.
