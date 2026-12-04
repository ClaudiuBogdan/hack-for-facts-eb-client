import { describe, expect, it } from 'vitest'
import { linesMap, mayorsMap, presidentMap, turnoutMap } from './front-door-map'

const pct = (share: number) => `${(100 * share).toFixed(1)}%`

describe('the front door map', () => {
  it('colours each county by the line with the most mayors, says a tie, and leaves a county without figures out', () => {
    const map = mayorsMap(
      [
        { code: 'CJ', mayors: [{ line: 'pnl', value: 40, suspect: false }, { line: 'psd', value: 20, suspect: false }], councillors: null },
        { code: 'AB', mayors: [{ line: 'pnl', value: 30, suspect: false }, { line: 'psd', value: 30, suspect: false }], councillors: null },
        { code: 'BV', mayors: null, councillors: null },
        { code: 'SB', mayors: [{ line: 'pnl', value: 1, suspect: true }], councillors: null },
        // the lists folded into „other" may hold one larger than PSD: no leader is established
        { code: 'IS', mayors: [{ line: 'psd', value: 10, suspect: false }, { line: 'other', value: 12, suspect: false }], councillors: null },
      ],
    )
    expect([...map.cells.keys()]).toEqual(['CJ', 'AB', 'SB', 'IS'])
    expect(map.cells.get('CJ')?.label).toBe('Cluj: PNL, 40 de primari')
    expect(map.cells.get('SB')?.label).toBe('Sibiu: PNL, 1 primar · defect cunoscut')
    expect(map.cells.get('AB')?.label).toBe('Alba: egalitate')
    expect(map.cells.get('AB')).toHaveProperty('link.to', '/alegeri/analize')
    expect(map.legend.map((item) => item.text)).toEqual(['PNL · 2 județe', 'egalitate · 1 județ', 'lider nedeterminat · 1 județ'])
    expect(map.rows.find((row) => row.key === 'IS')?.cells[0]).toBe('lider nedeterminat')
    expect(map.rows.map((row) => row.name)).toEqual(['Alba', 'Cluj', 'Iași', 'Sibiu'])
  })

  it('names the runoff’s county leader by party, an independent by ballot name, and leaves a one-candidate county out', () => {
    const map = presidentMap(
      [
        { code: 'CJ', first: { label: 'Ion Exemplu', line: 'ind', votes: 60, share: 0.6 }, second: { label: 'AUR', line: 'aur', votes: 40, share: 0.4 }, tied: false },
        { code: 'TM', first: { label: 'AUR', line: 'aur', votes: 55, share: 0.55 }, second: { label: 'Ion Exemplu', line: 'ind', votes: 45, share: 0.45 }, tied: false },
        { code: 'B', first: { label: 'Ion Exemplu', line: 'ind', votes: 50, share: 0.5 }, second: { label: 'AUR', line: 'aur', votes: 50, share: 0.5 }, tied: true },
        { code: 'AB', first: { label: 'Ion Exemplu', line: 'ind', votes: 600, share: 1 }, second: null, tied: false },
      ],
      pct,
    )
    expect(map.cells.get('CJ')?.label).toBe('Cluj: Ion Exemplu, 60.0%')
    expect(map.cells.get('TM')?.label).toBe('Timiș: AUR, 55.0%')
    expect(map.cells.get('B')?.label).toBe('București: egalitate')
    expect(map.cells.has('AB')).toBe(false)
    expect(JSON.stringify([...map.cells.values(), ...map.legend, ...map.rows])).toContain('Ion Exemplu')
  })

  it('reads a party election’s leader from the county’s valid votes, never from a county with none', () => {
    const map = linesMap(
      [
        // one unmapped list may hold 70 of the 100 votes: PSD's 30 does not establish a lead
        { code: 'CJ', votes: [{ line: 'psd', value: 30, suspect: false }, { line: 'other', value: 70, suspect: false }], whole: 100, verified: true },
        { code: 'AB', votes: [], whole: 0, verified: true },
      ],
      pct,
    )
    expect([...map.cells.keys()]).toEqual(['CJ'])
    expect(map.cells.get('CJ')?.label).toBe('Cluj: lider nedeterminat')
    const sure = linesMap([{ code: 'CJ', votes: [{ line: 'psd', value: 60, suspect: false }, { line: 'other', value: 40, suspect: false }], whole: 100, verified: true }], pct)
    expect([...sure.cells.keys()]).toEqual(['CJ'])
    expect(sure.cells.get('CJ')?.label).toBe('Cluj: PSD, 60.0% din voturile raportate')
  })

  it('names a sure leader with its share of the county’s valid votes', () => {
    const map = linesMap([{ code: 'CJ', votes: [{ line: 'psd', value: 30, suspect: false, share: 0.3 }, { line: 'pnl', value: 20, suspect: false }], whole: 100, verified: true }], pct)
    expect([...map.cells.keys()]).toEqual(['CJ'])
    expect(map.cells.get('CJ')?.label).toBe('Cluj: PSD, 30.0%')
  })

  it('shades turnout in five equal steps between the served rates, a county without a rate left out', () => {
    const map = turnoutMap(
      [
        { code: 'CJ', rate: 0.5 },
        { code: 'AB', rate: 0.7 },
      ],
      pct,
    )
    expect(map.cells.get('CJ')?.className).toBe('fill-choropleth-1')
    expect(map.cells.get('AB')?.className).toBe('fill-choropleth-5')
    expect(map.legend).toHaveLength(5)
    expect(turnoutMap([], pct).legend).toEqual([])
  })
})
