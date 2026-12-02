import { describe, expect, it } from 'vitest'
import { flagsOf, sampleIndices } from './sample-flags'

describe('sampleIndices', () => {
  it('spreads the samples over the whole list, in order, once each', () => {
    expect(sampleIndices(100, 4)).toEqual([12, 37, 62, 87])
    expect(sampleIndices(3, 10)).toEqual([0, 1, 2])
    expect(sampleIndices(0, 5)).toEqual([])
    expect(sampleIndices(1, 1)).toEqual([0])
  })
})

describe('flagsOf', () => {
  it('counts 13-digit runs, the valid CNPs among them, and runs of 11 or more digits', () => {
    // 5990101401234 is the repo's test CNP, born in 2099; 1234567890123 fails the month.
    const flags = flagsOf('Cod 5990101401234, apoi 1234567890123 și 98765432101 și CUI 4267117')
    expect(flags.cnpLike).toBe(2)
    expect(flags.validCnp).toBe(1)
    expect(flags.longDigitRuns).toBe(3)
  })

  it('names the person-form marks a reviewer should look at', () => {
    expect(flagsOf('Popescu Ion PFA, Î.I. Ionescu, Persoană fizică autorizată, întreprindere familială').personForms).toEqual([
      'pfa',
      'î.i.',
      'persoană fizică autorizată',
      'întreprindere familială',
    ])
    expect(flagsOf('Secțiunea II a autostrăzii, IF the data').personForms).toEqual([])
  })

  it('counts the word candidat, for the election pages', () => {
    expect(flagsOf('Candidații și candidatul independent').candidateWords).toBe(2)
  })

  it('finds nothing in a page about a public body', () => {
    expect(flagsOf('Municipiul București — Buget 2025, CUI 4267117')).toEqual({ cnpLike: 0, validCnp: 0, longDigitRuns: 0, personForms: [], candidateWords: 0 })
  })
})
