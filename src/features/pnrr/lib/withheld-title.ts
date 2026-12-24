import { PNRR_TITLE_FLAG_SERVED } from './title-flag'

/**
 * A project's title as the API gives it. The API can withhold a title: it then sends none and says so in a flag beside
 * it. That is not the same as a project whose source has no title, and every place that shows a project tells the two
 * apart. A title that is sent is always shown: the client holds no rule of its own about titles.
 */
export type PnrrTitleState = 'shown' | 'withheld' | 'absent'

/** The title in a GraphQL selection, with its flag once the API serves it. */
export const PNRR_TITLE_FIELDS = PNRR_TITLE_FLAG_SERVED ? 'contractTitle contractTitleWithheld' : 'contractTitle'

/** `withheld` only for the reason the pages have words for; any other value reads as no title given. */
export function pnrrTitleState(title: string | null | undefined, flag: string | null | undefined): PnrrTitleState {
  if (title?.trim()) return 'shown'
  return flag === 'privacy' ? 'withheld' : 'absent'
}
