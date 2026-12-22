/**
 * The day up to which the site's legislation data holds every repeal and amendment (`YYYY-MM-DD`): one published later
 * may be missing, so an act's status can still say „În vigoare" after its repeal, and its text can be an older one
 * (LEG-N168, I-07; owner, 22 December 2026).
 *
 * The ONE place for this date: the act page's head, the lists that show a status, the box about the text shown, the page's meta description and
 * JSON-LD, its share image and its WebMCP tools all read it. When the data is current again, set it to `null` and they
 * all go quiet; bump `SHARE_IMAGE_VERSIONS['legal-act']` with it, because the card then draws every status again.
 */
export const LEGAL_CHANGES_KNOWN_UNTIL: string | null = '2026-05-19'
