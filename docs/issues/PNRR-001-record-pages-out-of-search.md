# PNRR-001: Pages of single PNRR projects and beneficiaries are out of search

**Status:** open (filed 24 December 2026). **Owner:** client-seo-ssr. **Priority:** after the late reads and the first data card (root, 24 December).
**Related:** `src/routes/pnrr_.proiecte_.$projectKey.tsx`, `src/routes/pnrr_.organizatii_.$cui.tsx`, GSC-001 T1.

## What is so today

Every page `/pnrr/proiecte/<key>` and `/pnrr/organizatii/<cui>` says `noindex,follow`. Its head names only the kind of page.

Both pages are drawn in the browser (`ssr: false`). The server answers these pages before it reads anything, so it cannot tell what kind of record a page is
about. Every record page is kept out of search until it can.

## What it costs

A crawler that runs no scripts got an empty page under a raw key, so nothing is lost there. Google runs scripts: it may have held pages of public bodies and
companies with their full text, and those leave its index too. How many is not known.

## What closes it

1. A bounded read on the server for both pages, with a 503 when it is late (as the other record pages answer).
2. The page is open to search only when the API says that the record is a public body's or a company's. Anything else, and anything unread, stays `noindex`.
   No list of ids.
3. A name and title in the head of an open page, a canonical, the language pair; then the project type in a sitemap.
4. The rule is reviewed before it goes live.
