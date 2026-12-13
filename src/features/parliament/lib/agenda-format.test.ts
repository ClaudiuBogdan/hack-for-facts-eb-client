import { describe, expect, it } from 'vitest'

import {
  agendaChamberLabel,
  agendaDaysSpanMonths,
  agendaItemKindLabel,
  agendaSittingDays,
  formatAgendaDayShortWithYear,
  formatAgendaDays,
  agendaResolutionLabel,
  agendaSpan,
  cleanAgendaSourceText,
  agendaYearOptions,
  formatAgendaDay,
  formatAgendaDayRange,
  formatAgendaDayShort,
  isJointSittingTitle,
  parseAgendaSearch,
  partitionByDate,
  sittingDateSourceLabel,
} from './agenda-format'

describe('sittingDateSourceLabel', () => {
  it('says nothing when the date came from the sitting own transcript', () => {
    // stenogram_session is the authority — a caveat here would be noise.
    expect(sittingDateSourceLabel('stenogram_session')).toBeUndefined()
  })

  it('CAVEATS a date that came from the planned week', () => {
    // The weekly programme disagreed with the printed transcript on 4 of the 5
    // sittings it dated (ids=8224 says 21 Dec; cdep.ro prints 29 Dec).
    const label = sittingDateSourceLabel('weekly_agenda')
    expect(label).toBeDefined()
    expect(label).toContain('planificat')
  })

  it('says plainly when the source published no trustworthy date', () => {
    expect(sittingDateSourceLabel('none')).toContain('nu a publicat')
  })

  it('stays silent on a provenance it does not know, instead of inventing one', () => {
    expect(sittingDateSourceLabel('something_new_from_the_server')).toBeUndefined()
  })
})

describe('agendaResolutionLabel', () => {
  it('flags a candidate mapping as probable, never as certain', () => {
    expect(agendaResolutionLabel('candidate')).toBe('Corespondență probabilă')
  })

  it('adds nothing to an exact mapping', () => {
    expect(agendaResolutionLabel('exact')).toBeUndefined()
    expect(agendaResolutionLabel(undefined)).toBeUndefined()
  })
})

describe('agendaItemKindLabel', () => {
  it('labels the kinds the server emits', () => {
    expect(agendaItemKindLabel('debate')).toBe('Dezbatere')
    expect(agendaItemKindLabel('administrative')).toBe('Punct administrativ')
  })

  it('falls back rather than rendering a raw server token', () => {
    expect(agendaItemKindLabel('brand_new_kind')).toBe('Neclasificat')
  })
})

describe('agendaChamberLabel', () => {
  it('names the chamber in full', () => {
    expect(agendaChamberLabel('camera_deputatilor')).toBe('Camera Deputaților')
    expect(agendaChamberLabel('comun')).toBe('Ședință comună')
  })
})

describe('partitionByDate', () => {
  it('separates undated rows into their own bucket rather than sorting them last', () => {
    // An undated sitting is a different statement, not a later one. Folding it
    // into the tail of a chronology reads as "this happened after".
    const { dated, undated } = partitionByDate([
      { date: '2026-06-24' },
      { date: undefined },
      { date: '2026-06-08' },
    ])
    expect(dated.map((r) => r.date)).toEqual(['2026-06-08', '2026-06-24'])
    expect(undated).toHaveLength(1)
  })

  it('handles an all-undated list without inventing an order', () => {
    const { dated, undated } = partitionByDate([{ date: undefined }, { date: undefined }])
    expect(dated).toHaveLength(0)
    expect(undated).toHaveLength(2)
  })

  it('does not mutate its input', () => {
    const rows = [{ date: '2026-06-24' }, { date: '2026-06-08' }]
    partitionByDate(rows)
    expect(rows.map((r) => r.date)).toEqual(['2026-06-24', '2026-06-08'])
  })
})

describe('formatAgendaDay', () => {
  it('prints a calendar day and NEVER a time', () => {
    // The page ran these date-only values through a date+time formatter and
    // printed "27 iulie 2026 la 03:00" — a sitting time the source never
    // published, invented out of a timezone offset.
    expect(formatAgendaDay('2026-07-27')).toBe('27 iulie 2026')
    expect(formatAgendaDay('2026-07-27')).not.toMatch(/\d\d:\d\d/)
  })

  it('does not shift the day for a reader west of Bucharest', () => {
    // Read as calendar parts, so there is no local-time round trip to shift it.
    expect(formatAgendaDay('2026-01-01')).toBe('1 ianuarie 2026')
  })

  it('returns the raw value rather than inventing one it cannot read', () => {
    expect(formatAgendaDay('nu-e-o-data')).toBe('nu-e-o-data')
  })
})

describe('formatAgendaDayRange', () => {
  it('says a single day once', () => {
    expect(formatAgendaDayRange('2026-06-24', '2026-06-24')).toBe('24 iunie 2026')
  })

  it('collapses the repeated month and year across a sitting week', () => {
    expect(formatAgendaDayRange('2026-07-27', '2026-07-31')).toBe('27 – 31 iulie 2026')
  })

  it('keeps both months when the week straddles one', () => {
    expect(formatAgendaDayRange('2026-03-30', '2026-04-01')).toBe(
      '30 martie – 1 aprilie 2026',
    )
  })

  it('keeps both years when the week straddles one', () => {
    expect(formatAgendaDayRange('2025-12-30', '2026-01-02')).toBe(
      '30 decembrie 2025 – 2 ianuarie 2026',
    )
  })

  it('is undefined when there is no dated day to print', () => {
    expect(formatAgendaDayRange(undefined, undefined)).toBeUndefined()
  })

  it('speaks English on a page read with lang=en, in the same day-first order', () => {
    expect(formatAgendaDay('2026-07-27', 'en')).toBe('27 July 2026')
    expect(formatAgendaDayRange('2026-06-24', '2026-06-24', 'en')).toBe('24 June 2026')
    expect(formatAgendaDayRange('2026-07-27', '2026-07-31', 'en')).toBe('27 – 31 July 2026')
    expect(formatAgendaDayRange('2026-03-30', '2026-04-01', 'en')).toBe('30 March – 1 April 2026')
    expect(formatAgendaDayRange('2025-12-30', '2026-01-02', 'en')).toBe('30 December 2025 – 2 January 2026')
  })
})

describe('agendaSpan', () => {
  it('spans the dated days and counts the undated ones apart', () => {
    const span = agendaSpan([
      { date: '2026-07-31' },
      { date: '2026-07-27' },
      {},
      { date: '2026-07-29' },
    ])
    expect(span).toEqual({
      from: '2026-07-27',
      to: '2026-07-31',
      datedDays: 3,
      undatedDays: 1,
    })
  })

  it('reports no range when the source dated nothing', () => {
    expect(agendaSpan([{}, {}])).toEqual({ datedDays: 0, undatedDays: 2 })
  })
})

describe('isJointSittingTitle', () => {
  it('recognises the source own words for a joint sitting', () => {
    // 220 of 1,297 agendas are joint sittings, yet `chamber` reads
    // camera_deputatilor on every row — so labelling those "Camera Deputaților"
    // is wrong, and the standing Senate caveat does not apply to them.
    expect(
      isJointSittingTitle(
        'Ordinea de zi pentru sedinţa comună a Camerei Deputaţilor şi Senatului din 22 decembrie 2011',
      ),
    ).toBe(true)
    expect(isJointSittingTitle('Ordinea de zi pentru sedinţe comune din 5 mai 2004')).toBe(
      true,
    )
  })

  it('leaves a single-chamber sitting alone', () => {
    expect(
      isJointSittingTitle(
        'Ordinea de zi pentru sedinţa Camerei Deputaţilor din 27 - 31 iulie 2026',
      ),
    ).toBe(false)
    expect(isJointSittingTitle('Ordinea de zi din 15 decembrie 2011')).toBe(false)
    expect(isJointSittingTitle(undefined)).toBe(false)
  })

  it('does not fire on "raport comun", which lives in item text', () => {
    // Matched only right after "ședinț", so a joint committee report cannot
    // turn a Chamber sitting into a joint one.
    expect(
      isJointSittingTitle(
        'Ordinea de zi pentru sedinţa Camerei Deputaţilor — raport comun al comisiilor',
      ),
    ).toBe(false)
  })
})

describe('agendaYearOptions', () => {
  it('runs from the current year back to the first year the source publishes', () => {
    const years = agendaYearOptions(new Date('2026-07-28T00:00:00Z'))
    expect(years[0]).toBe(2026)
    expect(years[years.length - 1]).toBe(2001)
    expect(years).toHaveLength(26)
  })
})

describe('parseAgendaSearch', () => {
  it('reads the filters a shared link carries', () => {
    expect(parseAgendaSearch({ pagina: 3, an: 2019, q: ' buget ' })).toEqual({
      pagina: 3,
      an: 2019,
      q: 'buget',
    })
  })

  it('drops page 1, so the canonical URL stays bare', () => {
    expect(parseAgendaSearch({ pagina: 1 })).toEqual({})
  })

  it('drops a year the archive cannot hold instead of querying for it', () => {
    expect(parseAgendaSearch({ an: 1990 })).toEqual({})
    expect(parseAgendaSearch({ an: 'anul-trecut' })).toEqual({})
  })

  it('survives a hand-edited param', () => {
    // A number is how the router reads `?q=42`: it stays a search (below). Anything else that is not text drops.
    expect(parseAgendaSearch({ pagina: 'x', q: { not: 'text' } })).toEqual({})
    expect(parseAgendaSearch({ q: 4.5e20 })).toEqual({})
  })
})

describe('cleanAgendaSourceText', () => {
  it('recovers the committee welded to the flags that followed it', () => {
    // The extraction joined the source's block-separated parts with nothing
    // between them. 3.5% of rapporteur strings arrive like this.
    expect(
      cleanAgendaSourceText(
        'Comisia pentru administraţie publicăProcedură de urgenţăCameră decizionalăSe dezbate sub rezerva depunerii raportului',
      ),
    ).toBe('Comisia pentru administraţie publică')
  })

  it('cuts at the FIRST flag, not the last', () => {
    expect(
      cleanAgendaSourceText(
        'Comisia pentru sănătate şi Comisia juridicăCameră decizionalăSe dezbate sub rezerva depunerii raportului comun',
      ),
    ).toBe('Comisia pentru sănătate şi Comisia juridică')
  })

  it('drops a date the extractor severed at the full stop', () => {
    // "Adoptat de Senat -2.06.2026" arrives as "Adoptat de Senat -2"; 24,733 of
    // 80,186 dispositions end this way. A partial date is worse than none.
    expect(cleanAgendaSourceText('Adoptat de Senat -2')).toBe('Adoptat de Senat')
  })

  it('leaves a clean value untouched', () => {
    expect(cleanAgendaSourceText('Comisia juridică')).toBe('Comisia juridică')
    expect(cleanAgendaSourceText('Adoptat de Senat')).toBe('Adoptat de Senat')
  })

  it('returns nothing when the field held only a flag', () => {
    expect(cleanAgendaSourceText('Procedură de urgenţă')).toBeUndefined()
    expect(cleanAgendaSourceText(undefined)).toBeUndefined()
    expect(cleanAgendaSourceText('')).toBeUndefined()
  })
})

describe('formatAgendaDayShort', () => {
  it('drops the year, which the heading above the chips already carries', () => {
    expect(formatAgendaDayShort('2026-07-27')).toBe('27 iul.')
    expect(formatAgendaDayShort('2026-03-30')).toBe('30 mart.')
  })

  it('leaves May unabbreviated, since it is already short', () => {
    expect(formatAgendaDayShort('2026-05-04')).toBe('4 mai')
  })

  it('never prints a time', () => {
    expect(formatAgendaDayShort('2026-07-27')).not.toMatch(/\d\d:\d\d/)
  })

  it('returns the raw value rather than inventing one it cannot read', () => {
    expect(formatAgendaDayShort('nu-e-o-data')).toBe('nu-e-o-data')
  })
})

describe('formatAgendaDays', () => {
  const on = (...dates: (string | undefined)[]) => dates.map((date) => ({ date }))

  it('names two days of one month, which a span would read as three', () => {
    expect(formatAgendaDays(on('2026-12-09T10:00:00+02:00', '2026-12-07'))).toBe('7 și 9 decembrie 2026')
    expect(formatAgendaDays(on('2026-12-07', '2026-12-09'), 'en')).toBe('7 and 9 December 2026')
  })

  it('says a run of three or more days as a span, and days apart one by one', () => {
    expect(formatAgendaDays(on('2026-08-03', '2026-08-04', '2026-08-05', '2026-08-06'))).toBe('3 – 6 august 2026')
    expect(formatAgendaDays(on('2021-03-09', '2021-03-10', '2021-03-12'))).toBe('9, 10 și 12 martie 2021')
  })

  it('says one day once, and a day planned twice once', () => {
    expect(formatAgendaDays(on('2026-06-24', '2026-06-24'))).toBe('24 iunie 2026')
  })

  it('falls back to a span over two months, and says so', () => {
    const sittings = on('2026-06-30', '2026-07-01')
    expect(formatAgendaDays(sittings)).toBe('30 iunie – 1 iulie 2026')
    expect(agendaDaysSpanMonths(sittings)).toBe(true)
    expect(agendaDaysSpanMonths(on('2026-12-07', '2026-12-09'))).toBe(false)
  })

  it('invents no day for an agenda with none dated', () => {
    expect(formatAgendaDays(on(undefined))).toBeUndefined()
    expect(agendaSittingDays(on(undefined, '2026-12-07'))).toEqual(['2026-12-07'])
  })
})

describe('formatAgendaDayShortWithYear', () => {
  it('prints a short day with its year in either language', () => {
    expect(formatAgendaDayShortWithYear('2026-12-05')).toBe('5 dec. 2026')
    expect(formatAgendaDayShortWithYear('2026-12-05', 'en')).toBe('5 Dec 2026')
    expect(formatAgendaDayShortWithYear('nu-e-o-data')).toBe('nu-e-o-data')
  })
})

describe('parseAgendaSearch, a number typed as the search', () => {
  it('keeps `?q=2019` (read by the router as a number) as a date search', () => {
    expect(parseAgendaSearch({ q: 2019 })).toEqual({ q: '2019' })
  })
})

it('overrides rejected keys when the router merges the parent search', () => {
  const raw = { q: true, pagina: 'x', an: 1500 }
  expect({ ...raw, ...parseAgendaSearch(raw) }).toStrictEqual({ q: undefined, pagina: undefined, an: undefined })
})
