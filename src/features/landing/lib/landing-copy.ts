import { msg } from '@lingui/core/macro'

/**
 * The landing's hero line, shared by the page and its markdown (`../agent/landing-markdown.ts`), so the two cannot
 * drift. A descriptor, resolved per request (see `landing-groups.ts` for why not a `t` call).
 */
export const HERO_SUBTITLE = msg`Din surse oficiale, pentru decizii informate.`
