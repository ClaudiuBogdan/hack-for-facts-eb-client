import { describe, expect, it } from 'vitest'
import { mapRejectedBy, mapRepeal, repealSaid } from './act-repeal'

const by = (actId: string, displayCitation: string | null, den: string | null = null) => ({ actId, displayCitation, canonical: { den } })

describe('mapRepeal', () => {
  it('reads the day and the repealing act by its citation', () => {
    expect(mapRepeal({ from: '2031-12-31', by: by('149144', 'Legea nr. 100/2024') })).toEqual({ from: '2031-12-31', by: { actId: '149144', name: 'Legea nr. 100/2024' } })
  })

  it('never names a law by a bare „Doc nr.": the reviewed number, else the Portal’s title', () => {
    expect(mapRepeal({ from: '2026-08-25', by: by('2861289', 'Doc nr. 313329', 'CODUL AMENAJĂRII') })?.by).toEqual({ actId: '2861289', name: 'Legea nr. 169/2026' })
    expect(mapRepeal({ from: '2026-08-25', by: by('5', 'Doc nr. 41', 'NORME din 3 mai 2020') })?.by).toEqual({ actId: '5', name: 'Norme din 3 mai 2020' })
  })

  it('keeps the day when the repealing act is not public, and is no repeal without a day', () => {
    expect(mapRepeal({ from: '2024-12-31', by: null })).toEqual({ from: '2024-12-31', by: null })
    for (const nothing of [undefined, null, {}, { from: null, by: by('1', 'Legea nr. 1/2020') }, { from: 'curând', by: null }]) expect(mapRepeal(nothing)).toBeNull()
  })
})

describe('mapRejectedBy', () => {
  it('names the law that rejected the ordinance, and nothing for any other act', () => {
    expect(mapRejectedBy({ actId: '144315', displayCitation: 'Legea nr. 117/2001' })).toEqual({ actId: '144315', name: 'Legea nr. 117/2001' })
    for (const nothing of [undefined, null, { actId: '1', displayCitation: null }]) expect(mapRejectedBy(nothing)).toBeNull()
  })
})

describe('repealSaid', () => {
  const repeal = { from: '2026-12-23', by: null }
  it('tells a repeal that happened from one ahead, and is silent once the day has come under another status', () => {
    expect(repealSaid(repeal, 'abrogat', '2026-12-23')).toBe('happened')
    expect(repealSaid(repeal, 'modificat', '2026-12-22')).toBe('ahead')
    expect(repealSaid(repeal, null, '2026-12-22')).toBe('ahead')
    expect(repealSaid(repeal, 'modificat', '2026-12-23')).toBeNull()
    expect(repealSaid(null, 'abrogat')).toBeNull()
  })
})
