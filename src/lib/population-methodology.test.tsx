import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PopulationMethodologyNote } from '@/components/normalization/population-methodology-note'
import { AnnualPopulationSchema } from './api/annual-population'
import { populationMethodologyReference, populationSourceLink, populationSourceWebUrl } from './population-methodology'

describe('population source', () => {
  it.each([
    'http://statistici.insse.ro:8077/tempo-ins/matrix/POP107D?lang=ro',
    'https://statistici.insse.ro/tempoins/index.jsp?ind=POP107D&lang=ro&page=tempo3',
  ])('sends the INS POP107D table to our dataset page, in the same tab (%s)', (sourceUrl) => {
    expect(populationSourceLink(sourceUrl)).toEqual({ href: '/ins/seturi/POP107D', external: false })
  })

  it('opens the dataset page on the place the figure is for, when the entity has one', () => {
    const sourceUrl = 'http://statistici.insse.ro:8077/tempo-ins/matrix/POP107D?lang=ro'
    expect(populationSourceLink(sourceUrl, 'siruta:54975')).toEqual({ href: '/ins/seturi/POP107D?teritoriu=siruta%3A54975', external: false })
    expect(populationSourceLink('https://example.org/ins.pdf', 'siruta:54975')).toEqual({ href: 'https://example.org/ins.pdf', external: true })
  })

  it('keeps an English reader in English: the dataset page reads its language from the address', () => {
    const sourceUrl = 'http://statistici.insse.ro:8077/tempo-ins/matrix/POP107D?lang=ro'
    expect(populationSourceLink(sourceUrl, 'siruta:54975', 'en')?.href).toBe('/ins/seturi/POP107D?teritoriu=siruta%3A54975&lang=en')
    expect(populationSourceLink(sourceUrl, null, 'en')?.href).toBe('/ins/seturi/POP107D?lang=en')
    expect(populationSourceLink(sourceUrl, 'siruta:54975', 'ro')?.href).toBe('/ins/seturi/POP107D?teritoriu=siruta%3A54975')
  })

  it.each([
    'https://bucuresti.insse.ro/wp-content/uploads/2020/07/POPULATIA-DUPA-DOMICILIU-LA-1-IANUARIE_2020.pdf',
    'https://example.org/POP107D',
    'not a url',
  ])('keeps any other page or document as it is, in a new tab (%s)', (sourceUrl) => {
    expect(populationSourceLink(sourceUrl)).toEqual({ href: sourceUrl, external: true })
  })

  it('opens another INS table on its TEMPO page, in the page’s language, never the matrix API (owner, 5 Dec 2026)', () => {
    expect(populationSourceLink('http://statistici.insse.ro:8077/tempo-ins/matrix/POP108D?lang=ro')).toEqual({
      href: 'http://statistici.insse.ro/tempoins/index.jsp?ind=POP108D&lang=ro&page=tempo3',
      external: true,
    })
    expect(populationSourceLink('http://statistici.insse.ro:8077/tempo-ins/matrix/ACC101B', null, 'en')).toEqual({
      href: 'http://statistici.insse.ro/tempoins/index.jsp?ind=ACC101B&lang=en&page=tempo3',
      external: true,
    })
  })

  it('gives no link for any other outside API: the page names INS', () => {
    expect(populationSourceLink('https://example.org/population.json')).toBeNull()
  })
})

const MATRIX_POP107D = 'http://statistici.insse.ro:8077/tempo-ins/matrix/POP107D?lang=ro'
const TEMPO_POP107D = 'http://statistici.insse.ro/tempoins/index.jsp?ind=POP107D&lang=ro&page=tempo3'

/** Owner, 5 Dec 2026: INS's matrix API never reaches the page, not even in the query cache the HTML carries. */
describe('populationSourceWebUrl: the address the data keeps', () => {
  it('turns an INS matrix read into its TEMPO page, whatever the spelling', () => {
    expect(populationSourceWebUrl(MATRIX_POP107D)).toBe(TEMPO_POP107D)
    expect(populationSourceWebUrl('//statistici.insse.ro.:8077/tempo-ins/matrix/ACC101B')).toBe(
      'http://statistici.insse.ro/tempoins/index.jsp?ind=ACC101B&lang=ro&page=tempo3',
    )
  })

  it('gives no address for an INS API read without a table code: the page names INS', () => {
    expect(populationSourceWebUrl('http://statistici.insse.ro:8077/tempo-ins/context/')).toBeNull()
  })

  it('marks in the cache that a source was named when it drops the address, so the badge never claims a sum', () => {
    const metadata = (sourceUrl: string | null) =>
      AnnualPopulationSchema.parse({
        territoryId: 1,
        year: 2025,
        population: '100',
        metadata: { sourceYearMin: 2025, sourceYearMax: 2025, maxCarryAge: 0, carriedCount: 0, provisionalCount: 0, sourceUrl },
      }).metadata
    expect(metadata('https://example.org/population.json')).toMatchObject({ sourceUrl: null, sourceWithheld: true })
    expect(metadata('http://statistici.insse.ro:8077/tempo-ins/context/')).toMatchObject({ sourceUrl: null, sourceWithheld: true })
    expect(metadata(null)?.sourceWithheld).toBeUndefined()
    expect(metadata(MATRIX_POP107D)?.sourceWithheld).toBeUndefined()
  })

  it('drops any other outside API, and keeps a page or a document', () => {
    expect(populationSourceWebUrl('https://example.org/population.json')).toBeNull()
    expect(populationSourceWebUrl('https://example.org/ins.pdf')).toBe('https://example.org/ins.pdf')
    expect(populationSourceWebUrl(null)).toBeNull()
  })

  it('is what the population schema hands the query cache, and the link still opens our dataset page', () => {
    const parsed = AnnualPopulationSchema.parse({
      territoryId: 1,
      year: 2025,
      population: '100',
      metadata: { sourceYearMin: 2025, sourceYearMax: 2025, maxCarryAge: 0, carriedCount: 0, provisionalCount: 0, sourceUrl: MATRIX_POP107D },
    })
    expect(parsed.metadata?.sourceUrl).toBe(TEMPO_POP107D)
    expect(populationSourceLink(TEMPO_POP107D)).toEqual({ href: '/ins/seturi/POP107D', external: false })
  })
})

describe('population methodology', () => {

  it('names our dataset page, as a full address, in exported files', () => {
    const reference = populationMethodologyReference()
    expect(reference).toContain('https://transparenta.eu/ins/seturi/POP107D')
    expect(reference).not.toContain('insse.ro')
  })

  it('links the methodology note to our dataset page, in the same tab', () => {
    render(<PopulationMethodologyNote />)
    const link = screen.getByRole('link', { name: 'INS' })
    expect(link).toHaveAttribute('href', '/ins/seturi/POP107D')
    expect(link).not.toHaveAttribute('target')
  })
})
