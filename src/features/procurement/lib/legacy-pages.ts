/**
 * PROC-001 (owner, 29 November 2026, via root: "Hide pages"): the contract and procedure pages read only legacy
 * procurement, which the API has retired (`legacy_retired`). Until they move to v3 they are hidden:
 * - `/procurement/contracts/$id` and `/procurement/procedures/$id` answer 404, on the server and in the browser;
 * - nothing links to them: record rows show their text unlinked, and search leaves out those result kinds.
 * A direct purchase's page stays: a release id reads v3, and an old numeric id already answers 404.
 * Showing them again is setting this to false once their reads are v3.
 */
export const LEGACY_RECORD_PAGES_HIDDEN: boolean = true
