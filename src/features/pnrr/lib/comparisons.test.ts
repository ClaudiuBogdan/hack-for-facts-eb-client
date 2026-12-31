import { describe, expect, it } from 'vitest'
import { compareRecord } from './comparisons'

const compare = (overrides: Partial<Parameters<typeof compareRecord>[0]>) =>
  compareRecord({
    techProgress: 50,
    finProgress: 50,
    endDate: '2027-01-01',
    markedComplete: false,
    sourceBeneficiaryType: 'UAT',
    listDate: '2026-10-15',
    ...overrides,
  })

describe('the comparisons of one record', () => {
  it.each([
    ['nothing stands out', {}, []],
    ['29.99% done, a day after the end', { techProgress: 29.99, endDate: '2026-10-14' }, ['low-after-end']],
    ['30% done after the end', { techProgress: 30, endDate: '2026-10-14' }, []],
    ['the end is the day of the list', { techProgress: 0, finProgress: null, endDate: '2026-10-15' }, []],
    ['finished by the ministry', { techProgress: 20, endDate: '2026-10-14', markedComplete: true }, []],
    ['no end date', { techProgress: 0, finProgress: null, endDate: null }, []],
    ['no list date', { techProgress: 0, finProgress: null, endDate: '2020-01-01', listDate: null }, []],
    ['a payment at 0%', { techProgress: 0, finProgress: 0.07 }, ['paid-at-zero']],
    ['100% paid at 0%', { techProgress: 0, finProgress: 100 }, ['paid-at-zero', 'paid-far-ahead']],
    ['50% paid at 0%', { techProgress: 0, finProgress: 50 }, ['paid-at-zero']],
    ['nothing paid at 0%', { techProgress: 0, finProgress: 0 }, []],
    ['100% paid', { techProgress: 100, finProgress: 100 }, []],
    ['a hair over 100%', { techProgress: 100, finProgress: 100.01 }, ['over-100-paid']],
    ['over 100% at 0% done', { techProgress: 0, finProgress: 101 }, ['over-100-paid']],
    ['50 points ahead', { techProgress: 30.1, finProgress: 80.1 }, []],
    ['50.01 points ahead', { techProgress: 30.1, finProgress: 80.11 }, ['paid-far-ahead']],
    ['three at once', { techProgress: 0, finProgress: 60, endDate: '2025-06-19' }, ['low-after-end', 'paid-at-zero', 'paid-far-ahead']],
    ['no percentage at all', { techProgress: null, finProgress: null, endDate: '2020-01-01' }, []],
    ['only a stage', { techProgress: 'under-30-reported' as const, finProgress: null, endDate: '2020-01-01' }, []],
    ['a contract with a European institution', { techProgress: 0, finProgress: 76.08, sourceBeneficiaryType: 'Instituție financiară \neuropeană' }, []],
    ['a firm whose type only names Europe', { techProgress: 0, finProgress: 40, sourceBeneficiaryType: 'Societate europeană' }, ['paid-at-zero']],
  ])('%s', (_name, record, expected) => {
    expect(compare(record)).toEqual(expected)
  })
})
