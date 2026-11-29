import { describe, expect, it } from 'vitest'
import { formatEntityDisplayName } from './entity-display-name'

// Names as the source spells them (capitals, often without diacritics) and as a reader writes them.
const CASES: ReadonlyArray<readonly [string, string]> = [
  ['MUNICIPIUL BUCURESTI', 'Municipiul Bucuresti'],
  ['CLUJ-NAPOCA', 'Cluj-Napoca'],
  ['DIRECTIA GENERALA DE ASISTENTA SOCIALA SI PROTECTIA COPILULUI SECTOR 1', 'Directia Generala de Asistenta Sociala si Protectia Copilului Sector 1'],
  ['SPITALUL CLINIC DE URGENTA PENTRU COPII GRIGORE ALEXANDRESCU', 'Spitalul Clinic de Urgenta pentru Copii Grigore Alexandrescu'],
  ['DE LA MUNICIPIUL X', 'De la Municipiul X'],
  // A word after an opening quote or bracket is a word (client-seo-ssr's review).
  ['COLEGIUL NATIONAL "MIHAI EMINESCU" BOTOSANI', 'Colegiul National "Mihai Eminescu" Botosani'],
  ['LICEUL TEORETIC „ION CREANGA"', 'Liceul Teoretic „Ion Creanga"'],
  ['SCOALA GIMNAZIALA NR. 1 (FOSTA NR. 3)', 'Scoala Gimnaziala Nr. 1 (Fosta Nr. 3)'],
  // Acronyms and legal forms stay in capitals, dotted or not; Roman numerals too.
  ['COMPANIA NATIONALA DE ADMINISTRARE A INFRASTRUCTURII RUTIERE SA', 'Compania Nationala de Administrare a Infrastructurii Rutiere SA'],
  ['SC APA CANAL SRL', 'SC Apa Canal SRL'],
  ['REGIA AUTONOMA JUDETEANA DE DRUMURI R.A.', 'Regia Autonoma Judeteana de Drumuri R.A.'],
  ['AGENTIA NATIONALA DE ADMINISTRARE FISCALA - ANAF', 'Agentia Nationala de Administrare Fiscala - ANAF'],
  ['LICEUL TEORETIC NR. II', 'Liceul Teoretic Nr. II'],
  ['SCOALA GIMNAZIALA NR. XIV', 'Scoala Gimnaziala Nr. XIV'],
  // A small word that ends the name, or stands before an initial, is a label or an initial (Codex review).
  ['SPITALUL JUDETEAN CORP A', 'Spitalul Judetean Corp A'],
  ['SCOALA GIMNAZIALA A I CUZA', 'Scoala Gimnaziala A I Cuza'],
  // "lui", "cel", "cea" are small words too (client-seo-ssr's review).
  ['COMUNA VALEA LUI MIHAI', 'Comuna Valea lui Mihai'],
  ['UNIVERSITATEA STEFAN CEL MARE DIN SUCEAVA', 'Universitatea Stefan cel Mare din Suceava'],
  // The older cedilla spelling (U+015E) and a decomposed comma-below (S + U+0326) are the same small word.
  ['DIRECTIA DE ASISTENTA SOCIALA \u015eI PROTECTIA COPILULUI', 'Directia de Asistenta Sociala \u015fi Protectia Copilului'],
  ['DIRECTIA DE ASISTENTA SOCIALA S\u0326I PROTECTIA COPILULUI', 'Directia de Asistenta Sociala \u0219i Protectia Copilului'],
]

describe('formatEntityDisplayName', () => {
  it.each(CASES)('writes %s as a reader does', (source, expected) => {
    expect(formatEntityDisplayName(source, 'ro')).toBe(expected)
  })

  it.each(CASES)('writes %s the same way in the English interface: the names are Romanian', (source, expected) => {
    expect(formatEntityDisplayName(source, 'en')).toBe(expected)
  })

  it('keeps the diacritics the source has and adds none', () => {
    expect(formatEntityDisplayName('DIRECȚIA GENERALĂ DE ASISTENȚĂ SOCIALĂ ȘI PROTECȚIA COPILULUI', 'ro')).toBe(
      'Direcția Generală de Asistență Socială și Protecția Copilului',
    )
  })
})
