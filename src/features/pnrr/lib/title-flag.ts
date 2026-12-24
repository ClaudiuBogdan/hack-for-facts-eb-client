/**
 * Whether the API serves its flag for a title it withholds (`contractTitleWithheld`). It does: the client asks for it. An
 * API that does not know a field refuses the whole query, so turn this off before running against an older one.
 */
export const PNRR_TITLE_FLAG_SERVED: boolean = true
