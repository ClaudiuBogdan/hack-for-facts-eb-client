import { describe, expect, it } from 'vitest'
import { rankedCsv } from './analytics-csv'

describe('rankedCsv', () => {
  const rows = [
    { label: 'Guvernul, României', n: 5 },
    { label: 'Parlamentul', n: 3 },
  ]

  it('writes the layer\'s counts, the selection\'s total and the layer on every row', () => {
    expect(rankedCsv({ rows, rest: 0, total: 8, layerId: '4', rowName: 'Emitent' })).toBe('Emitent,acte,total_selectie,strat\r\n"Guvernul, României",5,8,4\r\nParlamentul,3,8,4')
  })

  it('adds the rows the layer left out as one row, so the file adds up to the selection', () => {
    expect(rankedCsv({ rows, rest: 12, total: 20, layerId: '4', rowName: 'Emitent' })).toBe(
      'Emitent,acte,total_selectie,strat\r\n"Guvernul, României",5,20,4\r\nParlamentul,3,20,4\r\n"(restul, nelistat)",12,20,4',
    )
  })

  it('neutralises a label a spreadsheet would read as a formula', () => {
    const csv = rankedCsv({ rows: [{ label: '=SUM(A1)', n: 2 }, { label: '@cmd', n: 1 }, { label: '-2+3', n: 1 }], rest: 0, total: 4, layerId: '4', rowName: '+Tip' })
    expect(csv).toBe("'+Tip,acte,total_selectie,strat\r\n'=SUM(A1),2,4,4\r\n'@cmd,1,4,4\r\n'-2+3,1,4,4")
  })

  it('guards a label as the site\'s other files do: a plain decimal is a number, never a formula', () => {
    expect(rankedCsv({ rows: [{ label: '-1', n: 1 }], rest: 0, total: 1, layerId: '4', rowName: 'Tip' })).toBe('Tip,acte,total_selectie,strat\r\n-1,1,1,4')
  })
})
