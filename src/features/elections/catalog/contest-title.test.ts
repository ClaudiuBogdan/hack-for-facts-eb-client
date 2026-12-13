import { describe, expect, it } from 'vitest'
import { translatorFor } from '@/lib/i18n'
import type { ElectionContest } from '@/schemas/elections-catalog'
import { buildContestDocumentTitle, contestBallotDate, contestHeading, contestPlaceLabel } from './elections-catalog-text'

/**
 * Two contests for the same office in the same place — the European Parliament in România in 2007, 2009 and 2014, a
 * town's mayor in 2020 and 2024 — were one title and one heading: "România · Parlamentul European", H1 "România"
 * (GSC-001 A6). The ballot day, in the contest's key, tells them apart.
 */
const KEY_2009 = 'ro:european:2009:2009-06-07:european_parliament:national'
const KEY_2014 = 'ro:european:2014:2014-05-25:european_parliament:national'

const contest = (contestKey: string): ElectionContest =>
  ({
    contestKey,
    occurrenceKey: contestKey,
    eventKey: contestKey.split(':').slice(0, 3).join(':'),
    office: 'european_parliament',
    jurisdiction: { name: null, placeType: 'national', placeKey: 'ro' },
    status: 'final',
    replacedBy: null,
    race: null,
  }) as unknown as ElectionContest

describe('an election contest’s title and heading (GSC-001 A6)', () => {
  const ro = translatorFor('ro', `/alegeri/contest/${KEY_2009}`)

  it('reads the ballot day from the key, or the year when the key has no day', () => {
    expect(contestBallotDate(ro, KEY_2009)).toBe('7 iunie 2009')
    expect(contestBallotDate(ro, 'ro:parliamentary:2012::chamber:national')).toBe('2012')
    expect(contestBallotDate(ro, 'not-a-key')).toBeNull()
  })

  it('names the ballot day in the document title, so two years never share one', () => {
    const t2009 = buildContestDocumentTitle(ro, { contestKey: KEY_2009, place: 'România', office: 'Parlamentul European' })
    const t2014 = buildContestDocumentTitle(ro, { contestKey: KEY_2014, place: 'România', office: 'Parlamentul European' })
    expect(t2009).toContain('România · Parlamentul European · 7 iunie 2009')
    expect(t2009).not.toBe(t2014)
  })

  it('names the ballot day in the page heading', () => {
    expect(contestHeading(ro, contest(KEY_2009))).toBe('România · 7 iunie 2009')
    expect(contestHeading(ro, contest(KEY_2009))).not.toBe(contestHeading(ro, contest(KEY_2014)))
    // A referendum is headed by its question, as before.
    expect(contestHeading(ro, { ...contest(KEY_2009), ballotQuestion: 'Sunteți de acord…?' })).toBe('Sunteți de acord…?')
  })

  it('names a locality with its county, so two places of one name never share a title or heading (review)', () => {
    const victoria = (county: string, siruta: string): ElectionContest =>
      ({
        ...contest(`ro:local:2024:2024-06-09:mayor:uat:${siruta}`),
        office: 'mayor',
        jurisdiction: { name: 'VICTORIA', placeType: 'uat', placeKey: `uat:${siruta}`, countyName: county, countyCode: null, sirutaCode: siruta },
      }) as unknown as ElectionContest
    const braila = victoria('Brăila', '44435')
    const iasi = victoria('Iași', '100004')
    expect(contestPlaceLabel(ro, braila)).toBe('VICTORIA (Brăila)')
    expect(contestHeading(ro, braila)).not.toBe(contestHeading(ro, iasi))
    const title = (c: ElectionContest) => buildContestDocumentTitle(ro, { contestKey: c.contestKey, place: contestPlaceLabel(ro, c), office: 'Primar' })
    expect(title(braila)).not.toBe(title(iasi))
    // A national contest names România alone.
    expect(contestPlaceLabel(ro, contest(KEY_2009))).toBe('România')
  })
})
