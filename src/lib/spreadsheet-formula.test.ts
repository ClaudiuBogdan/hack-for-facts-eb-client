import { describe, expect, it } from 'vitest'
import { neutralizeSpreadsheetFormula } from './spreadsheet-formula'

describe('neutralizeSpreadsheetFormula', () => {
  it.each(['=1+1', '+1+1', '-1+1', '@SUM(A1)', '\t=1+1', '\r=1+1', '=HYPERLINK("https://bad.test")'])(
    'guards a cell a spreadsheet would read as a formula: %j',
    (text) => {
      expect(neutralizeSpreadsheetFormula(text)).toBe(`'${text}`)
    },
  )

  it.each(['-1234.56', '1234.56', '-5', '0', '1234.000001'])(
    'writes a plain decimal as it is: %s',
    (text) => {
      expect(neutralizeSpreadsheetFormula(text)).toBe(text)
    },
  )

  it.each(['Comuna Sibiel', 'UAT Orașul Cisnădie', '', 'A = B', 'x-y'])('writes ordinary text as it is: %j', (text) => {
    expect(neutralizeSpreadsheetFormula(text)).toBe(text)
  })
})
