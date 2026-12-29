import { describe, expect, it } from 'vitest'
import Papa from 'papaparse'
import { asCsv } from './download'
import { filingFor, filingForPair } from './filing'
import { rows } from './filing-2027.json'
import { breakdown, domains, findLine, institutions, total } from './proposal'

describe('21 and 23 December state budget proposals', () => {
  it('reconciles all original pages in lei, preserving both unpublished amounts', () => {
    expect(Object.keys(rows)).toHaveLength(210)
    expect(rows['/'].filed).toBe(507_666_977_000)
    expect(total.draft27 - rows['/'].filed).toBe(-408_438_000)
    for (const { url } of Object.values(rows)) {
      const source = new URL(url)
      expect(source.origin).toBe('https://www.cdep.ro')
      expect(source.hash).toMatch(/^#page=[1-9][0-9]*$/u)
      expect(source.pathname).not.toContain('/raport/')
    }
    for (const lines of [institutions, domains]) {
      let sum = 0
      for (const line of lines) {
        const { filed } = filingFor(line)
        expect(filed).not.toBeNull()
        const cells = breakdown(line).map(({ right, left, valuesRon }) => {
          const value = filingForPair(right.code, left.code).filed
          expect(value === null).toBe(valuesRon.draft27 === null)
          return value
        })
        expect(cells.reduce<number>((n, value) => (value === null ? n : n + value), 0)).toBe(filed)
        sum += filed!
      }
      expect(sum).toBe(rows['/'].filed)
    }
  })

  it('exports the source of the estimate separately from the revised amount and the XML', () => {
    const data = Papa.parse<Record<string, string>>(asCsv([findLine('i25')!], 'prelim26'), {
      delimiter: ';',
      header: true,
      skipEmptyLines: true,
    })
    expect(data.errors).toEqual([])
    expect(data.data[0]).toMatchObject({
      proiect_21_dec_2027_lei: '51064859000',
      proiect_2027_lei: '51175159000',
      modificare_21_23_dec_lei: '110300000',
    })
    expect(data.data[0].link_estimat_2026).toBe(data.data[0].link_proiect_21_dec)
    expect(data.data[0].link_proiect).not.toBe(data.data[0].link_proiect_21_dec)
  })
})
