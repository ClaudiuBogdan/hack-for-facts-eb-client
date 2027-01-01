# One direct purchase

`/procurement/direct-acquisitions/$id` takes the identifier in the path.
There are no page-specific search keys.
The copy button copies the portal code, which is separate from the path identifier.
`PURCHASE_RECORDS_IN_SEARCH` is false.
The route sets `noindex,follow` and supplies no canonical or language links for the record.
See [PROC-007](../../../issues/PROC-007-purchase-records-out-of-search.md).

## Resolving an address

`isReleaseId` in `api/procurement-da-release-api.ts` recognizes exactly 64 lowercase hexadecimal characters.
`readDaRelease` supplies the release state.
`fetchReleasePurchase` reads `ProcurementDaPurchase` with its items and then buyer and CPV labels.
`mapReleasePurchase` builds the sheet from that answer.

For another identifier, `resolveLegacyLink` can match an electronic catalogue record by its portal code.
`ProcurementDaLookup` must return exactly one purchase.
The server redirects to that identifier with 302 and preserves English when selected.
In the browser `fetchPurchaseForPage` follows a match.
`useReleaseUrl` replaces the address with the returned release identifier and removes the old query after navigation.

With no unique match or with the release off, the legacy path uses `fetchDirectPurchase`.
A retired legacy source gives a missing record.
A failure confined to the detail field can leave a record with temporary detail unavailability.
An unresolved lookup is a failed read.

## Rendering and states

`readProcurementDirectPurchaseForSsr` loads the record first, then the link to the supplier's own page.
The record has a six-second deadline.
The link has two seconds.
The browser reads the context, once, when a reader is within a screen of its band.
For a release attempt that `mayBeRedone`, it reads the context with the page: the head names the redo, in room kept for the line.
A page at a legacy address that is being replaced leaves the context to the release address.
While `PURCHASE_RECORDS_IN_SEARCH` is true the server reads the context too, under the same six seconds, because `isPurchaseInSearch` judges the neighbouring records.
A failed link lookup leaves out that link.
Client navigation starts the record read and returns immediately.
`hooks/use-procurement-direct-purchase.ts` uses separate query keys for the three answers.
How long an answer may be kept: [`design.md`](../design.md) §24.4 to §24.5a.

| Result | Server | Browser |
| --- | --- | --- |
| Missing purchase | 404 | Missing-record notice |
| Release identifier while the release is off | 503 | Unavailable notice without automatic query retry on that error |
| Unresolved address, late or failed record read | 503 | Loading placeholders, then the result or a retry |
| Found | Sheet, the context band with its heading and parties | Uses a current seed and reads the context |

## Sheet and links

`DirectPurchaseHead` shows the outcome, title, parties, amount and day.
`shownDayOf` prefers finalization for a purchase and publication for other outcomes.
Each falls back to the other date.
`DirectPurchaseBlock` puts the facts beside the value and parties.
It shows the available description, decision steps and source.
The source can lead to the SEAP page or an export.
A release record can also show the data publication day.

`ReleaseValue` distinguishes counted, corrected and uncounted amounts.
Refused and expired offers appear struck through.
`DirectPurchaseReceipt` orders lines by value and shows the reported total separately.
A missing product list gets a source-specific message.
See [money and counts](../money-and-counts.md).

`DirectPurchaseContextBand` distinguishes unavailable context, its place before and while it is read, failure with retry and partial results with a reload notice.
The purchase remains visible.
`fetchDirectPurchaseContext` reads the pair's annual history from 2018 and each side's figures and rankings for the record year.
It asks for up to 100 ranking entries per side.
The displayed history and party counts use records and have the [DA-010](../issues/DA-010-purchase-count-holds-refused-offers.md) limitation.

`fetchReleaseAround` reads an accepted-record total and two nearby lists by finalization day.
It retries once if the three snapshots differ.
`aroundOf` removes duplicate identifiers and keeps up to three rows on each side.
Each other row links to its record.
A capped total or more accepted records than displayed can give a link to [analysis](analytics.md) for both parties.
`redoOf` matches an attempt to the nearest completed record with the same public title within zero to six days.
This is a title and date match.

`PartyName` uses the served links to [profiles](profile-pages.md).
`linkYearOf` passes the finalization year or publication fallback from 2018 through the year in progress.
`PartyBlock` can also link to a budget, company, institution or NGO page.

## Tests

See `src/routes/procurement/-direct-acquisition-route.test.ts` and `components/direct-purchase/procurement-direct-purchase-redirect.test.tsx` for addresses.
See `api/procurement-da-release-api.test.ts`, `api/procurement-da-release-around.test.ts` and `api/procurement-direct-purchase-ssr.test.ts` for reads.
See `components/direct-purchase/direct-purchase-context-reads.test.tsx` for when the browser asks for the context.
See `lib/direct-purchase-value.test.ts`, `lib/direct-purchase-model.test.ts` and `lib/purchase-search-eligibility.test.ts` for display rules.
