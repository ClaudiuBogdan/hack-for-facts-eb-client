import { describe, expect, it } from 'vitest'
import { entityHeadingName } from './entity-header.name'

describe('entityHeadingName', () => {
  it('word-cases the name and keeps the small words lower case', () => {
    expect(entityHeadingName('DIRECTIA GENERALA DE ASISTENTA SOCIALA SI PROTECTIA COPILULUI SECTOR 1', 'ro')).toBe(
      'Directia Generala de Asistenta Sociala si Protectia Copilului Sector 1',
    )
  })

  it('casts a Romanian name the same way in the English interface (review focus 4)', () => {
    expect(entityHeadingName('DIRECTIA GENERALA DE ASISTENTA SOCIALA SI PROTECTIA COPILULUI SECTOR 1', 'en')).toBe(
      'Directia Generala de Asistenta Sociala si Protectia Copilului Sector 1',
    )
  })

  it('keeps a small word capitalised when it opens the name', () => {
    expect(entityHeadingName('DE LA MUNICIPIUL X', 'ro')).toBe('De la Municipiul X')
  })

  it('writes acronyms in capitals', () => {
    expect(entityHeadingName('AUTORITATEA ANAF PENTRU X', 'ro')).toBe('Autoritatea ANAF pentru X')
  })

  it('word-cases each part of a hyphenated name', () => {
    expect(entityHeadingName('CLUJ-NAPOCA', 'ro')).toBe('Cluj-Napoca')
  })
})
