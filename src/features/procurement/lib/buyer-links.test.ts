import { describe, expect, it } from 'vitest'
import { awardYears, institutionLinkOf, linkedSupplierCode, sellerName, supplierRowName } from './buyer-links'
import { yearPeriod } from './profile-period.fixture'
import { comparableYears } from './supplier-links'

const BUYER = '4364446'
const year = yearPeriod(2025)
const NOW = new Date('2026-12-01T10:00:00Z')

describe('institutionLinkOf', () => {
  it('asks every question of the analysis for the institution', () => {
    expect(institutionLinkOf(BUYER, { tip: 'directe', period: year, dupa: 'inregistrari' }, NOW)).toEqual({ cumparator: 4364446, perioada: 2025, dupa: 'inregistrari' })
    expect(institutionLinkOf(BUYER, { tip: 'directe', period: year, dupa: 'firma' }, NOW)).toEqual({ cumparator: 4364446, perioada: 2025 })
    expect(institutionLinkOf(BUYER, { tip: 'contracte', furnizor: '9813902', period: year, dupa: 'inregistrari' }, NOW)).toEqual({
      tip: 'contracte',
      cumparator: 4364446,
      furnizor: 9813902,
      perioada: 2025,
      dupa: 'inregistrari',
    })
    expect(institutionLinkOf(BUYER, { tip: 'directe', period: comparableYears('2026-10'), dupa: 'an' }, NOW)).toEqual({ cumparator: 4364446, perioada: '2019-01..2026-10', dupa: 'an' })
    expect(institutionLinkOf(BUYER, { tip: 'acorduri', period: awardYears(2018, 2026), dupa: 'inregistrari' }, NOW)).toEqual({
      tip: 'acorduri',
      cumparator: 4364446,
      perioada: '2018-01..2026-12',
      dupa: 'inregistrari',
    })
  })

  it('writes no address for a supplier that must not travel, nor for a person’s code', () => {
    expect(institutionLinkOf(BUYER, { tip: 'directe', furnizor: null, period: year, dupa: 'inregistrari' }, NOW)).toBeNull()
    // A 13-digit code (month 99: no one's) is never written into an address, as a supplier or as the institution.
    expect(institutionLinkOf(BUYER, { tip: 'directe', furnizor: '1809901221140', period: year, dupa: 'inregistrari' }, NOW)).toBeNull()
    expect(institutionLinkOf('1809901221140', { tip: 'directe', period: year, dupa: 'inregistrari' }, NOW)).toBeNull()
  })
})

describe('linkedSupplierCode', () => {
  it('links a company the API names, by its fiscal code', () => {
    expect(linkedSupplierCode('direct', { key: '30153499', displayKind: 'company', displayName: 'Upper Level SRL' })).toBe('30153499')
    expect(linkedSupplierCode('contract', { key: '16634489', displayKind: 'company', displayName: 'Construct & Acting SRL' })).toBe('16634489')
  })

  it('links no reserved group, masked name, bare code or person’s code', () => {
    expect(linkedSupplierCode('direct', { key: 'natural_person', displayKind: null, displayName: null })).toBeNull()
    expect(linkedSupplierCode('contract', { key: 'withheld', displayKind: 'withheld', displayName: null })).toBeNull()
    expect(linkedSupplierCode('contract', { key: 'joint', displayKind: 'joint', displayName: null })).toBeNull()
    expect(linkedSupplierCode('direct', { key: '30111222', displayKind: 'person_masked', displayName: 'Ion P*** PFA' })).toBeNull()
    expect(linkedSupplierCode('direct', { key: '30111223', displayKind: 'code_only', displayName: null })).toBeNull()
    // Even served as a company, a 13-digit code is no fiscal code the page links.
    expect(linkedSupplierCode('direct', { key: '1809901221140', displayKind: 'company', displayName: 'X' })).toBeNull()
  })
})

describe('awardYears', () => {
  it('spans the contract awards from the page’s first year through the year given', () => {
    expect(awardYears(2018, 2026)).toEqual({ months: ['2018-01', '2026-12'] })
  })
})

describe('supplierRowName', () => {
  it('says a supplier as the API serves its bucket, and never prints a 13-digit code', () => {
    expect(supplierRowName('direct', { key: '30153499', displayKind: 'company', displayName: 'Upper Level SRL' })).toBe('Upper Level SRL')
    expect(supplierRowName('direct', { key: 'natural_person', displayKind: null, displayName: null })).toBe('Persoane fizice')
    expect(supplierRowName('contract', { key: 'withheld', displayKind: 'withheld', displayName: null })).toBe('Furnizori nenumiți')
    expect(supplierRowName('direct', { key: '1809901221140', displayKind: 'code_only', displayName: null })).toBe('Furnizor nenumit')
    expect(supplierRowName('direct', { key: '1809901221140', displayKind: 'person_masked', displayName: 'Ion P***' })).toBe('Furnizor nenumit')
    expect(sellerName('1809901221140', () => 'CUI 1809901221140')).toBe('Furnizor nenumit')
    expect(sellerName('9813902', () => 'Costalex Construct SRL')).toBe('Costalex Construct SRL')
  })
})
