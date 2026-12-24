# PROC-007: Pages of single direct purchases are out of search for now

**Status:** open (filed 24 December 2026). **Owner:** client-seo-ssr, on root's word. **Related:** `src/features/procurement/lib/purchase-records-search.ts`, GSC-001.

Every page `/procurement/direct-acquisitions/<id>` says `noindex,follow` in its head and in `X-Robots-Tag`, in every state and both languages. It names no address of its own and no
language pair, and its preview names the kind of page and the buyer. The reader's page is unchanged. Lists, institutions, suppliers and contract awards stay in search.
The Markdown of a company names its newest direct purchases by their kind, as those pages name themselves.

**What opens them again:** `PURCHASE_RECORDS_IN_SEARCH = true`, one line, when root says so. The rules for an open page stay in the code and stay tested.
