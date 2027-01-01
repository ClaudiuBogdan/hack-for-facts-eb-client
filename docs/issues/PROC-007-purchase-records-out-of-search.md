# PROC-007: Pages of single direct purchases are out of search for now

**Status:** open (filed 24 December 2026). **Owner:** client-seo-ssr, on root's word. **Related:** `src/features/procurement/lib/purchase-records-search.ts`, GSC-001.

Every page `/procurement/direct-acquisitions/<id>` says `noindex,follow` in its head and in `X-Robots-Tag`, in every state and both languages. It names no address of its own and no
language pair, and its preview names the kind of page and the buyer. The reader's page is unchanged. Lists, institutions, suppliers and contract awards stay in search.
The Markdown of a company names its newest direct purchases by their kind, as those pages name themselves.

## When individual pages can return

Keep `PURCHASE_RECORDS_IN_SEARCH` off until the API supports `indexing` and `indexingKey` on detail and neighbouring records, both languages pass the release checks, and the release owner approves opening individual pages. With the switch off the client sends the existing queries. Turning it off again is the rollback. On, the server reads the purchases around each one before it answers (four requests more a view); off, the browser asks for them near their band.

With the switch on, the head and HTTP header use the same test in `purchase-search-eligibility.ts`. Only a complete, current, listed purchase with two named and linked parties and an explicit `OPEN` decision can qualify. When a neighbouring list applies, a successful read is required even if it is empty. Every displayed purchase must have the same nonempty `indexingKey`, which identifies the publication and the rule version. The client never requests the reason. A missing decision, an old API, a late read, or a stale publication keeps the page excluded. A browser cache entry cannot qualify a page.

Run `yarn test src/features/procurement/lib/purchase-search-eligibility src/features/procurement/api/procurement-da-search-query src/routes/procurement/-direct-acquisition-route src/routes/-late-record-heads` and `yarn run check`. Use the server runbook `docs/reviews/agent-search-evals.md` for the anonymous checks. Compare Romanian and English on a fixed sample. Keep dev excluded at the site level. Confirm the company Markdown writer still uses the record kind for direct purchases before enabling the switch.
