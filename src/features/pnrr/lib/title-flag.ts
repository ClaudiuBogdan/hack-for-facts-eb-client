/**
 * Whether the API serves its flag for a title it withholds (`contractTitleWithheld`). Off until it does: an API that
 * does not know a field refuses the whole query. Turn it on here, once the server has the field; nothing else changes.
 */
export const PNRR_TITLE_FLAG_SERVED: boolean = false
