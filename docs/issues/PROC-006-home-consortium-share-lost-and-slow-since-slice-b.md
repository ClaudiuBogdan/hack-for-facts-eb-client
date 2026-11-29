# PROC-006: Restore the front door's joint-venture share and take its national supplier breakdown off every render

**Status:** open (2026-11-28); waiting on root for the approach. **Type:** defect. **Priority:** P1, before the public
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

## Log

- 2026-11-28 · opened · Sol review of PROC-005, round 1 (P2: home not under the cap); checked live on Chronos dev
  (render 3.6–5.0 s, share missing) and on the dev API (`joint` bucket 63.6 %, `valueWithheldAssociationSum` null).
