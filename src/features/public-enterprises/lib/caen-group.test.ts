import { i18n } from '@lingui/core'
import { describe, expect, it } from 'vitest'
import { CAEN_REV3_DIVISIONS } from '@/features/private-companies/lib/caen-rev3-divisions'
import { CAEN_REV2_ANAF_TITLES } from './test/caen-rev2-anaf-titles'
import { CAEN_OTHER_TITLE, CAEN_SAME_TITLE, caenGroupOf } from './caen-group'

/** Cedilla and comma-below letters, case and spacing set aside; nothing else (owner, 3 Dec: names only where the titles agree). */
const sameText = (a: string, b: string) => {
  const norm = (text: string) => text.replace(/ş/gu, 'ș').replace(/Ş/gu, 'Ș').replace(/ţ/gu, 'ț').replace(/Ţ/gu, 'Ț').toLowerCase().replace(/\s+/gu, ' ').trim()
  return norm(a) === norm(b)
}

describe('caen-group', () => {
  it('pins the divisions whose official title is the same in CAEN Rev.2 (ANAF) and Rev.3 (ONRC), and those whose titles differ', () => {
    const rev3 = new Map(CAEN_REV3_DIVISIONS.map((division) => [division.code, i18n._(division.name)]))
    const both = Object.keys(CAEN_REV2_ANAF_TITLES).filter((code) => rev3.has(code))
    const same = both.filter((code) => sameText(CAEN_REV2_ANAF_TITLES[code]!, rev3.get(code)!))
    const other = both.filter((code) => !same.includes(code))
    expect([...CAEN_SAME_TITLE].sort()).toEqual(same.sort())
    expect([...CAEN_OTHER_TITLE].sort()).toEqual(other.sort())
    expect(same).toHaveLength(76)
    expect(other.sort()).toEqual(['32', '46', '47', '60', '62', '63', '73', '74', '93', '95'])
  })

  it('names a group with the same title in both, says the titles differ when they do, and keeps the bare code otherwise', () => {
    expect(caenGroupOf('49')).toEqual({ kind: 'named', code: '49', label: 'Transport rutier și feroviar' })
    expect(caenGroupOf('62')).toEqual({ kind: 'differs', code: '62' })
    // Rev.3 has no 45; ANAF's page prints no title for 77: neither is a difference anyone can show.
    expect(caenGroupOf('45')).toEqual({ kind: 'code', code: '45' })
    expect(caenGroupOf('77')).toEqual({ kind: 'code', code: '77' })
  })
})
