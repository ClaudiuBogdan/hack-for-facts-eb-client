# DA-010: The numbers of direct purchases and of their firms hold offers that were not purchases

Found 29 December 2026. Open: waits for the API to count the firms.

**What.** The pages count direct purchases with the analysis's `recordCount`: every record in
scope. It holds offers a firm refused, offers that expired and values not confirmed. The lei
beside it hold only the purchases that count, whose number is `withValueCount` (the release's
`countedCount`). So „a făcut N achiziții directe, de X lei" joins two different sets. The
numbers of suppliers and of institutions (`supplierCount`, `distinctSuppliers`,
`distinctAuthorities`) are taken over every record too.

**How much, 2025.**

| Scope | Purchases said | Counted | Firms said | Counted |
| --- | --- | --- | --- | --- |
| The country | 2,357,002 | 2,230,721 | 71,342 | 70,562 |
| CNAIR (16054368) | 534 | 303 | 342 | 173 |
| Institutul Clinic Fundeni (4204003) | 4,580 | 4,310 | 349 | 347 |

The lei are right, and so are the first firms and their shares of the lei. The averages per
purchase on the institution's and the supplier's pages already divide by the counted ones, and
the front door's bands by size add up to them. The company's page already tells the purchases
listed from the ones in its sums.

**Where.** `procurement-buyer-api.ts`, `procurement-supplier-api.ts`, `procurement-home-api.ts`,
`procurement-home-trends-api.ts`, `procurement-direct-purchase-api.ts` (the context of one
purchase) and `procurement-analytics-api.ts`.

**Repair.** All the numbers at once: corrected alone, the purchases would stand beside more
firms than there are purchases. Beside lei, say the counted number, read from the same block as
the lei. Null stays unknown, never zero. Only for direct purchases: on contracts
`withValueCount` leaves out one firm's joint wins. The month SEAP is complete to
(`cutoffMonth`) goes on reading every record: it measures the feed, not the purchases.

**Not a way round.** `valueMin: 0` leaves exactly the counted purchases, but the API then reads
rows instead of its rollup: about half a second for one institution's concentration, six to
seven for a series, some twenty for the country.
