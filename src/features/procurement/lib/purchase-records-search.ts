/**
 * The switch for pages of single direct purchases in search engines. Off for now: every such page says `noindex,follow`
 * in its head and in a header, names no address of its own, and its preview names the kind of page. On, it opens only the
 * pages the API clears, one by one (`purchase-search-eligibility.ts`); every other stays as it is while off. The lists,
 * the institutions, the suppliers and the contract awards are not concerned.
 */
export const PURCHASE_RECORDS_IN_SEARCH: boolean = false
