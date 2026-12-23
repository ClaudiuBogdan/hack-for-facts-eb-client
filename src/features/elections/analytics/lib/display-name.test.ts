import { describe, expect, it } from 'vitest'
import { ballotName, placeName } from './display-name'

describe('ballotName', () => {
  it('writes a candidate as a reader does', () => {
    expect(ballotName('CĂLIN GEORGESCU')).toBe('Călin Georgescu')
  })

  it('writes a list with hyphens word by word, small words lower case', () => {
    expect(ballotName('ALIANȚA CREȘTIN-LIBERALĂ PARTIDUL NAȚIONAL LIBERAL-PARTIDUL DEMOCRAT LIBERAL')).toBe('Alianța Creștin-Liberală Partidul Național Liberal-Partidul Democrat Liberal')
    expect(ballotName('ALIANȚA PENTRU ARGEȘ ȘI MUSCEL')).toBe('Alianța pentru Argeș și Muscel')
  })

  it('keeps party acronyms in capitals, also joined by a hyphen or a plus', () => {
    expect(ballotName('ALIANȚA DREPTATE ȘI ADEVĂR PNL-PD')).toBe('Alianța Dreptate și Adevăr PNL-PD')
    expect(ballotName('UNIUNEA SOCIAL-LIBERALĂ CLUJ PSD+PNL')).toBe('Uniunea Social-Liberală Cluj PSD+PNL')
  })

  it('keeps a local list’s acronyms joined by a plus, known or not', () => {
    expect(ballotName('ALIANȚA ELECTORALĂ PSD-PUSL')).toBe('Alianța Electorală PSD-PUSL')
    expect(ballotName('ALIANȚA USR - SENS')).toBe('Alianța USR - SENS')
    expect(ballotName('ALIANȚA UNIȚI PENTRU FLOREȘTI USR + ARI')).toBe('Alianța Uniți pentru Florești USR + ARI')
  })

  it('leaves a name already written for readers as it is', () => {
    expect(ballotName('Alianța Electorală PSD PNL')).toBe('Alianța Electorală PSD PNL')
  })
})

describe('placeName', () => {
  it('writes a place as a reader does', () => {
    expect(placeName('MUNICIPIUL CLUJ-NAPOCA')).toBe('Municipiul Cluj-Napoca')
  })

  it('never reads a place as a party acronym', () => {
    expect(placeName('AUREL VLAICU')).toBe('Aurel Vlaicu')
    expect(placeName('AUR')).toBe('Aur')
  })

  it('leaves a name already written for readers as it is', () => {
    expect(placeName('Baciu')).toBe('Baciu')
    expect(placeName('I.C.Brătianu')).toBe('I.C.Brătianu')
    expect(placeName('Poienile de sub Munte')).toBe('Poienile de sub Munte')
  })

  it('keeps initials joined by dots, and „sub" lower case inside a name', () => {
    expect(placeName('I.C.BRĂTIANU')).toBe('I.C.Brătianu')
    expect(placeName('POIENILE DE SUB MUNTE')).toBe('Poienile de sub Munte')
  })
})
