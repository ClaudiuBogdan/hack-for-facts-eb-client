import type { ElectionsReferendumKey } from '@/schemas/elections-search'

/** Each question's ballot day, its question on that day, and the day. */
export const REFERENDUM_QUESTIONS: Readonly<Record<ElectionsReferendumKey, { readonly occurrence: string; readonly question: 'q1' | 'q2'; readonly day: string }>> = {
  r2019a: { occurrence: 'ro:referendum:2019:2019-05-26', question: 'q1', day: '2019-05-26' },
  r2019b: { occurrence: 'ro:referendum:2019:2019-05-26', question: 'q2', day: '2019-05-26' },
  r2018: { occurrence: 'ro:referendum:2018:2018-10-06', question: 'q1', day: '2018-10-06' },
  r2012: { occurrence: 'ro:referendum:2012:2012-07-29', question: 'q1', day: '2012-07-29' },
  r2009a: { occurrence: 'ro:referendum:2009:2009-11-22', question: 'q1', day: '2009-11-22' },
  r2009b: { occurrence: 'ro:referendum:2009:2009-11-22', question: 'q2', day: '2009-11-22' },
  r2007b: { occurrence: 'ro:referendum:2007:2007-11-25:2007-11-25', question: 'q1', day: '2007-11-25' },
  r2007a: { occurrence: 'ro:referendum:2007:2007-05-19', question: 'q1', day: '2007-05-19' },
  r2003: { occurrence: 'ro:referendum:2003:2003-10-18', question: 'q1', day: '2003-10-18' },
  r1991: { occurrence: 'ro:referendum:1991:1991-12-08', question: 'q1', day: '1991-12-08' },
}

/** The referendums held over two days: the second, by the first (the API's `ballotEndDate`). */
export const REFERENDUM_SECOND_DAY: Readonly<Record<string, string>> = { '2003-10-18': '2003-10-19', '2018-10-06': '2018-10-07' }
