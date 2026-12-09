import { describe, expect, it } from 'vitest'
import { apiNumberToDisplay, displayToApi, isInvalidValue, numberCellToDisplay, readNumber, tidyValue } from './read-number'

const read = (text: string) => readNumber({ text })

describe('readNumber: the lead’s examples (decision 5)', () => {
  it('reads „1.234” as one thousand two hundred thirty-four', () => {
    expect(read('1.234')).toEqual({ value: 1234, display: '1234', api: '1234' })
  })

  it('reads „0.125” as a decimal: the integer part is 0', () => {
    expect(read('0.125')).toEqual({ value: 0.125, display: '0,125', api: '0.125' })
  })

  it('reads „12.5” as a decimal: one digit after the dot', () => {
    expect(read('12.5')).toEqual({ value: 12.5, display: '12,5', api: '12.5' })
  })

  it('reads the comma as the decimal mark', () => {
    expect(read('12,5')).toEqual({ value: 12.5, display: '12,5', api: '12.5' })
  })
})

describe('readNumber: the edges the decision leaves open, pinned', () => {
  it.each([
    ['1.234,5', 1234.5, '1234,5'],
    ['1.234.567', 1234567, '1234567'],
    ['1.234.567,89', 1234567.89, '1234567,89'],
    ['1 234,5', 1234.5, '1234,5'],
    ['1\u00a0234,5', 1234.5, '1234,5'],
    ['-0.125', -0.125, '-0,125'],
    ['\u22123', -3, '-3'],
    ['+3', 3, '3'],
    [',5', 0.5, '0,5'],
    ['.5', 0.5, '0,5'],
    ['1.2345', 1.2345, '1,2345'],
    ['1234.567', 1234.567, '1234,567'],
    ['007', 7, '7'],
    ['12,50', 12.5, '12,50'],
    ['-0', 0, '0'],
  ])('reads „%s” as %d, shown „%s”', (text, value, display) => {
    expect(read(text)).toMatchObject({ value, display })
  })

  it.each(['1,234.5', '1.234.5', '12,5,3', '1.23,5', '5,', '5.', '1e5', 'n/a', '12 lei', '--3', '-', ','])('refuses „%s”', (text) => {
    expect(read(text)).toBeNull()
  })

  it('reads an empty or blank field as no value, not as zero', () => {
    expect(read('')).toBeNull()
    expect(read('   ')).toBeNull()
    expect(isInvalidValue('')).toBe(false)
    expect(isInvalidValue('  ')).toBe(false)
    expect(isInvalidValue(undefined)).toBe(false)
  })

  it('keeps every digit typed: nothing is rounded', () => {
    expect(read('3,14159265358')).toMatchObject({ display: '3,14159265358', api: '3.14159265358' })
  })
})

describe('tidyValue: what the field shows once it is left', () => {
  it('shows what was understood', () => {
    expect(tidyValue(' 1.234 ')).toBe('1234')
    expect(tidyValue('12.5')).toBe('12,5')
  })

  it('leaves text that is not a number as typed (trimmed), so the author can fix it', () => {
    expect(tidyValue(' n/a ')).toBe('n/a')
    expect(isInvalidValue('n/a')).toBe(true)
  })

  it.each(['1.234', '1.234,5', '0.125', '12.5', '-0.125', '1.234.567', '1 234,5', '.5'])('is stable: reading what „%s” shows gives the same number', (text) => {
    const first = read(text)
    const second = read(tidyValue(text))
    expect(second).toEqual(first)
    expect(tidyValue(tidyValue(text))).toBe(tidyValue(text))
  })
})

describe('API and spreadsheet numbers: never read as typed text', () => {
  it('never reads an API value as grouped thousands', () => {
    expect(apiNumberToDisplay('1.234')).toBe('1,234')
    expect(apiNumberToDisplay('1e-7')).toBe('0,0000001')
    expect(apiNumberToDisplay('-12.50')).toBe('-12,5')
    expect(readNumber({ text: apiNumberToDisplay('1.234') })?.api).toBe('1.234')
  })

  it('shows no value for an empty API value, and text that is not a decimal as it came', () => {
    expect(apiNumberToDisplay(null)).toBe('')
    expect(apiNumberToDisplay(undefined)).toBe('')
    expect(apiNumberToDisplay('  ')).toBe('')
    expect(apiNumberToDisplay('n/a')).toBe('n/a')
  })

  it('reads a spreadsheet number cell as a number', () => {
    expect(numberCellToDisplay(1.234)).toBe('1,234')
    expect(numberCellToDisplay(1e-7)).toBe('0,0000001')
    expect(numberCellToDisplay(-3)).toBe('-3')
    expect(numberCellToDisplay(1190.0000000000002)).toBe('1190')
    expect(numberCellToDisplay(0.1 + 0.2)).toBe('0,3')
  })

  it('sends what the field shows as a decimal string', () => {
    expect(displayToApi('1234,5')).toBe('1234.5')
    expect(displayToApi('1.234,5')).toBe('1234.5')
    expect(displayToApi('12,5')).toBe('12.5')
    expect(displayToApi('n/a')).toBeNull()
    expect(displayToApi('')).toBeNull()
  })
})
