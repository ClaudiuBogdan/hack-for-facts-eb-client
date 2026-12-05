/**
 * Map e-licitatie / SEAP **custody** URLs to human-openable **client** views.
 *
 * The scrapper and GraphQL API store `source_url` as the retrievable `api-pub/...` endpoint used for extraction
 * (custody terminator), e.g.:
 *
 *   https://e-licitatie.ro/api-pub/PublicDirectAcquisition/getView/119138224
 *   https://e-licitatie.ro/api-pub/C_PUBLIC_CANotice/get/100245309
 *
 * Those URLs return JSON (or 403 outside a browser session) — they are not the public portal pages journalists
 * expect. The matching client views (confirmed by the scrapper's own referer URLs) are:
 *
 *   https://e-licitatie.ro/pub/direct-acquisition/view/119138224
 *   https://e-licitatie.ro/pub/notices/ca-notices/view-c/100245309
 *
 * Owner, 5 Dec 2026: the client shows the e-licitatie page, never the API. An `api-pub` address with no known page,
 * or any other outside API, gives null, and the page names SEAP as text. Pages and documents (TED, data.gov.ro,
 * `/pub/` URLs) come back unchanged. The rule itself lives in `@/lib/outside-source-url`.
 */
export { clientSourceUrl as toElicitatieClientUrl } from '@/lib/outside-source-url'
