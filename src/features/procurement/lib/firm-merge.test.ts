import { describe, expect, it } from 'vitest'
import { addFirm, distinctFirms, listedFirmKey } from './firm-merge'

type Firm = { readonly cui: string | null; readonly name: string }
const listOf = (...rows: readonly Firm[]) => {
  const firms = new Map<string, Firm>()
  const keys = rows.map((row) => addFirm(firms, row))
  return { keys, firms: [...firms.values()] }
}

describe('addFirm', () => {
  it('joins a row without a CUI to the firm of its name, whichever comes first', () => {
    const coded = { cui: '1590082', name: 'OMV PETROM S.A.' }
    const bare = { cui: null, name: 'Omv Petrom' }
    expect(listOf(coded, bare).firms).toEqual([coded])
    expect(listOf(bare, coded).firms).toEqual([coded])
    expect(listOf({ cui: '1', name: 'Alfa' }, { cui: '2', name: 'Alfa' }).firms).toHaveLength(2)
  })

  it('keeps rows with shortened names apart, from each other and from a coded row, in either order', () => {
    const short = { cui: null, name: 'A*** B***' }
    const coded = { cui: '30111222', name: 'A*** B***' }
    const firm = { cui: '1590082', name: 'AB SRL' }
    for (const rows of [[short, short], [short, coded], [coded, short], [firm, short], [short, firm]] as const) expect(listOf(...rows).firms).toHaveLength(2)
    const { keys } = listOf(short, { cui: null, name: 'Alfa' }, { cui: '5', name: 'Alfa' }, short, short)
    expect(new Set([keys[0], keys[3], keys[4]]).size).toBe(3)
  })

  it('knows a coded row by its code, its name shortened or not', () => {
    expect(listOf({ cui: '30111222', name: 'A*** B***' }, { cui: '30111222', name: 'A*** B***' }).firms).toHaveLength(1)
  })
})

describe('distinctFirms', () => {
  it('lists a firm once and every shortened name without a code by itself', () => {
    const rows = [{ cui: '1', name: 'Alfa SRL' }, { cui: '1', name: 'ALFA' }, { cui: null, name: 'Beta' }, { cui: null, name: 'BETA SRL' }, { cui: null, name: 'A***' }, { cui: null, name: 'A***' }]
    // Names as written: two spellings stand as two, as the pages count them.
    const listed = distinctFirms(rows)
    expect(listed.map((firm) => firm.name)).toEqual(['ALFA', 'Beta', 'BETA SRL', 'A***', 'A***'])
    expect(new Set(listed.map(listedFirmKey)).size).toBe(listed.length)
  })
})
